import asyncio
import dotenv

dotenv.load_dotenv()

from db.database import engine, Base
from db.migrations import ensure_billing_schema

# Import all models here so that they are registered with the Base metadata
from modules.users.models import User
from modules.auth.models import RefreshToken
from modules.tasks.models import Task
from modules.billing.models import CreditTransaction, WebhookEvent

async def init_db():
    print("Initializing database tables & running migrations...")
    await ensure_billing_schema(engine)
    print("Database tables and billing schema ready!")

if __name__ == "__main__":
    asyncio.run(init_db())
