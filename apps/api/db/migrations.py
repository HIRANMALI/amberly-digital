"""Idempotent database schema migrations for unified Plans & Credits billing."""

import logging
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine
from db.database import Base

# Ensure every model is registered on Base.metadata before create_all
import modules.users.models  # noqa: F401
import modules.auth.models  # noqa: F401
import modules.tasks.models  # noqa: F401
import modules.billing.models  # noqa: F401
import modules.consultations.models  # noqa: F401

logger = logging.getLogger(__name__)


async def _column_exists(conn, table_name: str, column_name: str) -> bool:
    return bool(
        await conn.scalar(
            text(
                "SELECT EXISTS (SELECT 1 FROM information_schema.columns "
                "WHERE table_name = :table_name AND column_name = :column_name)"
            ),
            {"table_name": table_name, "column_name": column_name},
        )
    )


async def ensure_billing_schema(engine: AsyncEngine) -> None:
    """Create missing tables and migrate to unified single-wallet credits schema."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        if conn.dialect.name != "postgresql":
            return

        # ── 1. Users table columns ─────────────────────────────────────
        has_user_credits = await _column_exists(conn, "users", "credits")
        has_plan_credits = await _column_exists(conn, "users", "plan_credits")
        has_bonus_credits = await _column_exists(conn, "users", "bonus_credits")

        user_alters = [
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS plan VARCHAR DEFAULT 'free' NOT NULL",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS plan_status VARCHAR DEFAULT 'active' NOT NULL",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS plan_interval VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS credits INTEGER DEFAULT 0 NOT NULL",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS credits_reset_at TIMESTAMP WITHOUT TIME ZONE",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS billing_provider VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS billing_customer_id VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS billing_subscription_id VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS source_brand VARCHAR DEFAULT 'amberlydigital' NOT NULL",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS total_time_seconds INTEGER DEFAULT 0 NOT NULL",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMP WITHOUT TIME ZONE",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS acquisition_source VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS acquisition_medium VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS acquisition_campaign VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS referrer_url VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS landing_page VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_page VARCHAR",
        ]
        for stmt in user_alters:
            await conn.execute(text(stmt))

        if not has_user_credits and (has_plan_credits or has_bonus_credits):
            plan_expr = "GREATEST(0, COALESCE(plan_credits, 0))" if has_plan_credits else "0"
            bonus_expr = "GREATEST(0, COALESCE(bonus_credits, 0))" if has_bonus_credits else "0"
            await conn.execute(text(f"UPDATE users SET credits = {plan_expr} + {bonus_expr}"))

        user_drops = [
            "ALTER TABLE users DROP CONSTRAINT IF EXISTS ck_users_plan_credits_nonneg",
            "ALTER TABLE users DROP CONSTRAINT IF EXISTS ck_users_bonus_credits_nonneg",
            "ALTER TABLE users DROP COLUMN IF EXISTS plan_credits",
            "ALTER TABLE users DROP COLUMN IF EXISTS bonus_credits",
            "ALTER TABLE users DROP COLUMN IF EXISTS daily_task_limit",
        ]
        for stmt in user_drops:
            await conn.execute(text(stmt))

        user_indexes = [
            "CREATE INDEX IF NOT EXISTS ix_users_plan ON users (plan)",
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_billing_customer_id ON users (billing_customer_id) WHERE billing_customer_id IS NOT NULL",
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_billing_subscription_id ON users (billing_subscription_id) WHERE billing_subscription_id IS NOT NULL",
            "CREATE INDEX IF NOT EXISTS ix_users_source_brand ON users (source_brand)",
        ]
        for stmt in user_indexes:
            await conn.execute(text(stmt))

        # ── 2. Tasks table columns ─────────────────────────────────────
        task_alters = [
            "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS credits_charged INTEGER DEFAULT 0 NOT NULL",
            "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMP WITHOUT TIME ZONE",
            "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS source_brand VARCHAR DEFAULT 'amberlydigital' NOT NULL",
            "ALTER TABLE tasks DROP COLUMN IF EXISTS charge_source",
            "ALTER TABLE tasks DROP COLUMN IF EXISTS plan_credits_used",
            "ALTER TABLE tasks DROP COLUMN IF EXISTS bonus_credits_used",
        ]
        for stmt in task_alters:
            await conn.execute(text(stmt))

        task_indexes = [
            "CREATE INDEX IF NOT EXISTS ix_tasks_user_created ON tasks (user_id, created_at)",
            "CREATE INDEX IF NOT EXISTS ix_tasks_user_status ON tasks (user_id, status)",
            "CREATE INDEX IF NOT EXISTS ix_tasks_source_brand ON tasks (source_brand)",
        ]
        for stmt in task_indexes:
            await conn.execute(text(stmt))

        # ── 3. Credit transactions table columns ───────────────────────
        has_tx_delta = await _column_exists(conn, "credit_transactions", "delta")
        has_tx_delta_plan = await _column_exists(conn, "credit_transactions", "delta_plan")
        has_tx_delta_bonus = await _column_exists(conn, "credit_transactions", "delta_bonus")
        has_tx_bal_plan = await _column_exists(conn, "credit_transactions", "balance_after_plan")
        has_tx_bal_bonus = await _column_exists(conn, "credit_transactions", "balance_after_bonus")

        await conn.execute(
            text("ALTER TABLE credit_transactions ADD COLUMN IF NOT EXISTS delta INTEGER DEFAULT 0 NOT NULL")
        )
        await conn.execute(
            text("ALTER TABLE credit_transactions ADD COLUMN IF NOT EXISTS balance_after INTEGER DEFAULT 0 NOT NULL")
        )

        if not has_tx_delta and (has_tx_delta_plan or has_tx_delta_bonus):
            dp = "COALESCE(delta_plan, 0)" if has_tx_delta_plan else "0"
            db_col = "COALESCE(delta_bonus, 0)" if has_tx_delta_bonus else "0"
            bp = "COALESCE(balance_after_plan, 0)" if has_tx_bal_plan else "0"
            bb = "COALESCE(balance_after_bonus, 0)" if has_tx_bal_bonus else "0"
            await conn.execute(
                text(f"UPDATE credit_transactions SET delta = {dp} + {db_col}, balance_after = {bp} + {bb}")
            )

        tx_drops = [
            "ALTER TABLE credit_transactions DROP COLUMN IF EXISTS delta_plan",
            "ALTER TABLE credit_transactions DROP COLUMN IF EXISTS delta_bonus",
            "ALTER TABLE credit_transactions DROP COLUMN IF EXISTS balance_after_plan",
            "ALTER TABLE credit_transactions DROP COLUMN IF EXISTS balance_after_bonus",
        ]
        for stmt in tx_drops:
            await conn.execute(text(stmt))

        # ── 4. Non-negative CHECK constraints (idempotent) ─────────────
        constraints = [
            ("users", "ck_users_credits_nonneg", "CHECK (credits >= 0)"),
            ("tasks", "ck_tasks_credits_charged_nonneg", "CHECK (credits_charged >= 0)"),
        ]
        for table_name, cname, expr in constraints:
            exists = await conn.scalar(
                text("SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = :cname)"),
                {"cname": cname},
            )
            if not exists:
                await conn.execute(
                    text(f"ALTER TABLE {table_name} ADD CONSTRAINT {cname} {expr}")
                )

        # ── 5. Backfill 30 signup credits for pre-existing users once ──
        await conn.execute(
            text(
                """
                WITH eligible AS (
                    SELECT u.id
                    FROM users u
                    LEFT JOIN credit_transactions ct ON ct.user_id = u.id
                    WHERE ct.id IS NULL AND u.credits = 0 AND u.plan = 'free'
                ),
                credited AS (
                    UPDATE users u
                    SET credits = 30
                    FROM eligible e
                    WHERE u.id = e.id
                    RETURNING u.id, u.credits
                )
                INSERT INTO credit_transactions (
                    id, user_id, delta, balance_after,
                    reason, actor, note, idempotency_key
                )
                SELECT
                    gen_random_uuid(), c.id, 30, c.credits,
                    'signup_bonus', 'system', 'Welcome bonus backfill', 'signup:' || c.id::text
                FROM credited c
                ON CONFLICT (idempotency_key) DO NOTHING
                """
            )
        )

    logger.info("[Migrations] Unified billing schema verified/updated successfully.")
