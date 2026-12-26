"""Server-side prompt templates and presets for AI Clothing Photoshoot."""

from dataclasses import dataclass
import random
from typing import Optional

SUPPORTED_WORKFLOWS = {"flat_lay_to_model", "ghost_mannequin", "backdrop_cleanup"}

MODEL_CATEGORIES: dict[str, str] = {
    "female": "a photorealistic adult female fashion model with natural skin texture and studio-ready styling",
    "male": "a photorealistic adult male fashion model with natural skin texture and studio-ready styling",
    "kids_girl": "a photorealistic young girl fashion model (age 6-9) with natural expression and age-appropriate styling",
    "kids_boy": "a photorealistic young boy fashion model (age 6-9) with natural expression and age-appropriate styling",
    "kids": "a photorealistic child fashion model (age 6-9) with natural expression and age-appropriate styling",
}

FRAMING_DESCRIPTIONS: dict[str, str] = {
    "full_body": "full-body e-commerce lookbook framing showing the complete styled outfit from head to toe",
    "three_quarter": "three-quarter catalog framing from head to mid-thigh highlighting the hero garment's drape alongside styled complementary bottom or top wear",
    "upper_body": "waist-up editorial catalog framing focusing closely on garment cut, neckline, and fabric texture, with any visible waist or hip area cleanly dressed in complementary bottom or top wear",
}

POSE_DESCRIPTIONS: dict[str, str] = {
    "standing_front": "standing straight facing the camera in a clean, natural e-commerce catalog pose with relaxed arms",
    "three_quarter_turn": "standing at a subtle three-quarter angle toward the camera to show garment silhouette and side drape",
    "back_view": "standing with their back facing directly toward the camera (hair neatly moved aside from the shoulders) to clearly showcase the entire rear view, back fit, seams, and back design of the garment",
    "walking": "captured mid-stride in a natural relaxed walking motion showing authentic fabric movement",
    "seated": "seated naturally on a minimal modern studio stool in a relaxed editorial posture showing realistic garment drape, waist fit, and leg creases",
    "casual": "standing in an effortless, natural editorial pose with relaxed posture and soft studio confidence",
}

SCENE_DESCRIPTIONS: dict[str, str] = {
    "studio_white": "clean seamless pure white (#FFFFFF) e-commerce photography studio background with soft diffused shadow beneath the subject",
    "warm_studio": "minimalist warm beige/cream seamless studio cyclorama backdrop with soft directional key lighting",
    "neutral_gray": "clean light neutral gray (#F1F5F9) commercial catalog studio background with crisp even lighting",
    "warm_cream": "soft warm ivory studio surface with gentle natural window-light shadows",
    "urban_street": "softly blurred modern city street sidewalk in natural daylight with clean architectural tones",
    "outdoor_park": "softly blurred sunlit outdoor park with warm golden-hour greenery and natural depth of field",
    "minimalist_concrete": "modern architectural concrete studio loft with soft natural daylight and clean shadows",
    "cafe_editorial": "tasteful softly blurred sunlit cafe terrace with warm editorial tones and shallow depth of field",
}

GARMENT_LOCK_RULES = (
    "Strictly preserve the exact uploaded garment design, true fabric weave and texture, exact color tone, "
    "all prints, typography, embroidery, logos, buttons, zippers, pocket placement, collar shape, and contrast stitching "
    "from the reference garment image(s) without inventing or altering any details of the uploaded garment."
)

OUTFIT_COMPLETION_RULE = (
    "Ensure the model is always completely and modestly clothed in a full lookbook outfit: "
    "if the uploaded reference image(s) show only upperwear/top wear (such as a shirt, t-shirt, blouse, polo, hoodie, sweater, jacket, or top), "
    "automatically dress the model in clean, well-fitted contrasting or matching bottom wear (tailored trousers, denim jeans, chinos, or a skirt in a complementary tone) so the lower body is always properly dressed; "
    "if the uploaded reference image(s) show only bottom wear/lowerwear (such as jeans, trousers, pants, shorts, skirt, or joggers), "
    "automatically dress the model in clean, well-fitted contrasting or matching upperwear (a crisp tee, shirt, blouse, or knit top in a complementary tone) so the upper body is always properly dressed; "
    "if both upperwear and lowerwear are provided, dress the model in both; "
    "and whenever full-body length or legs are visible, include clean, understated matching footwear. "
    "Keep any added complementary pieces understated so the uploaded garment remains the focal point."
)


def build_clothing_prompt(
    workflow: str,
    model_category: str = "female",
    framing: str = "three_quarter",
    pose: str = "standing_front",
    scene_id: str = "studio_white",
    custom_notes: Optional[str] = None,
    has_secondary_garment: bool = False,
    has_custom_model_ref: bool = False,
    model_desc_override: Optional[str] = None,
    model_lock_note: Optional[str] = None,
) -> tuple[str, str]:
    """Build a structured high-fidelity prompt and concise task summary label."""
    wf = workflow if workflow in SUPPORTED_WORKFLOWS else "flat_lay_to_model"
    notes = (custom_notes or "").strip()
    is_custom_scene = scene_id == "custom"
    scene_label = "Custom" if is_custom_scene else scene_id.replace("_", " ").title()
    scene_desc = SCENE_DESCRIPTIONS.get(scene_id, SCENE_DESCRIPTIONS["studio_white"])

    if wf == "ghost_mannequin":
        scene_line = (
            f"Place the garment centered in the following custom studio/background environment: {notes}."
            if is_custom_scene and notes
            else f"Place the garment centered on a {scene_desc}."
        )
        back_ref_note = (
            " Use the second reference photo to match the back neckline, inner collar detailing, and rear construction accurately."
            if has_secondary_garment
            else ""
        )
        if framing == "hollow_neckline":
            parts = [
                "Transform the garment from the reference image into a 3D invisible hollow ghost mannequin e-commerce photograph "
                "with a clear 3D hollow neckline opening.",
                "Completely remove any hanger, hook, mannequin, clips, background clutter, or human body, neck, head, and arms.",
                "Give the torso, shoulders, and sleeves natural, slightly inflated 3D worn volume instead of a flat 2D laydown, "
                "and clearly reveal the curved interior back collar, inner neckband lining, and soft concave shadow inside the hollow neck cavity "
                "so the viewer can see inside the back of the neckline in three dimensions." + back_ref_note,
                GARMENT_LOCK_RULES,
                scene_line,
                "High-resolution commercial product photography, crisp focus, accurate color fidelity.",
            ]
            style_label = "Hollow Neckline"
        else:
            parts = [
                "Transform the garment from the reference image into a symmetrical 3D invisible ghost mannequin e-commerce catalog packshot "
                "with natural 3D body drape, rounded shoulders, and crisp garment edges.",
                "Completely remove any hanger, hook, tags, clips, physical mannequin, or human body parts." + back_ref_note,
                GARMENT_LOCK_RULES,
                scene_line,
                "High-resolution commercial product photography, crisp focus, accurate color fidelity.",
            ]
            style_label = "Full Garment"
        if not is_custom_scene and notes:
            parts.append(f"Additional styling notes: {notes}.")
        summary = f"3D Shot ({style_label}) · {scene_label}"
        return " ".join(parts), summary

    if wf == "backdrop_cleanup":
        parts = [
            "Keep the exact person/model, face, skin, hair, body proportions, pose, hands, and every clothing item, "
            "fabric stripe/weave, print, text, embroidery, buttons, and accessories 100% identical without any alteration or reframing.",
        ]
        if is_custom_scene and notes:
            parts.append(
                f"Only modify or replace the background behind the subject as follows: {notes}. "
                "Match natural edge lighting and realistic ground shadow seamlessly without altering the subject or garment."
            )
        else:
            bg_line = (
                f"Only replace the background behind the subject with a {scene_desc}. "
                "Match natural edge lighting and realistic ground shadow seamlessly without altering the subject or garment."
            )
            if notes:
                bg_line += f" Additional instruction: {notes}."
            parts.append(bg_line)
        summary = f"Backdrop Swap · {scene_label}"
        return " ".join(parts), summary

    # Default: flat_lay_to_model
    cat_key = model_category if model_category in MODEL_CATEGORIES else "female"
    model_desc = (
        model_desc_override
        if model_desc_override
        else "the exact person/model shown in the custom model reference image, keeping their facial identity and natural build"
        if has_custom_model_ref
        else MODEL_CATEGORIES[cat_key]
    )
    frame_desc = FRAMING_DESCRIPTIONS.get(framing, FRAMING_DESCRIPTIONS["three_quarter"])
    pose_desc = POSE_DESCRIPTIONS.get(pose, POSE_DESCRIPTIONS["standing_front"])

    garment_instruction = (
        "Dress the model naturally in the uploaded garment, prioritizing the uploaded back garment view accurately for the rear design, back seams, and silhouette."
        if pose == "back_view" and has_secondary_garment
        else "Dress the model naturally in the uploaded garment using both the front and back reference views "
        "(or complementary garment piece), ensuring accurate front/back detailing, realistic fit, and fabric drape."
        if has_secondary_garment
        else "Dress the model naturally in the exact garment from the reference image, ensuring realistic fit and fabric drape."
    )

    env_line = (
        f"Use {frame_desc} set in the following custom environment: {notes}."
        if is_custom_scene and notes
        else f"Use {frame_desc} set against a {scene_desc}."
    )
    parts = [
        f"Commercial fashion e-commerce photoshoot featuring {model_desc}, {pose_desc}.",
        garment_instruction,
        OUTFIT_COMPLETION_RULE,
        GARMENT_LOCK_RULES,
        env_line,
        "Crisp commercial fashion photography, realistic skin and fabric micro-texture, balanced studio exposure.",
    ]
    if model_lock_note:
        parts.append(model_lock_note)
    if not is_custom_scene and notes:
        parts.append(f"Additional styling direction: {notes}.")

    summary_cat = {
        "kids_girl": "Kids · Girl",
        "kids_boy": "Kids · Boy",
    }.get(cat_key, cat_key.title())
    summary = f"On-Model ({summary_cat}) · {scene_label}"
    return " ".join(parts), summary


@dataclass(frozen=True)
class ClothingBatchSlot:
    """Single shot specification inside a multi-image clothing photoshoot batch."""

    prompt: str
    label: str
    slot_type: str  # "on_model" | "close_up" | "flat_lay" | "ghost" | "backdrop"
    uses_model: bool
    locked_prompt: Optional[str] = None


_FRONT_MULTI_POSE_POOL = [
    "standing_front",
    "three_quarter_turn",
    "casual",
    "walking",
    "seated",
]

_ON_MODEL_FRAMING_POOL = [
    "full_body",
    "three_quarter",
    "upper_body",
]

_ON_MODEL_ANGLE_HINTS: list[str] = [
    "",
    "Captured with a natural editorial weight shift and crisp camera perspective.",
    "Framed with subtle runway lookbook energy and clean silhouette definition.",
    "Lit with balanced directional studio fill that accentuates natural fabric drape.",
]

_VARIATION_HINTS: list[str] = [
    "",
    " Subtle editorial lighting variation with crisp edge definition and distinct natural framing.",
    " Soft directional studio fill variation highlighting fabric drape and texture depth.",
    " Crisp high-key studio lighting variation with natural shadow balance and clean silhouette.",
]

_LOCKED_MODEL_DESC = (
    "the exact same fashion model shown in the last reference portrait, "
    "preserving their identical facial features, skin tone, hair color, hairstyle, and natural build"
)
_LOCKED_MODEL_INSTRUCTION = (
    "MODEL IDENTITY LOCK: Keep the exact same individual model and complementary styling from the "
    "reference model portrait while changing only the pose, camera distance, and framing; "
    "strictly preserve all garment details from the original uploaded garment image(s)."
)

# Careful: avoid anatomical words flagged by minor-safety rules so adult & kids categories both stay safe.
_CLOSE_UP_VARIATIONS: list[tuple[str, str]] = [
    (
        "Close-Up · Collar & Texture",
        "tight editorial close-up fashion photograph framed closely from the lower chin to mid-torso "
        "on the model, highlighting the collar, neckline, shoulder seam, buttons or closures, and authentic "
        "fabric weave in crisp macro focus",
    ),
    (
        "Close-Up · Craft & Print",
        "tight commercial close-up detail shot framed closely around the garment front, upper sleeves, "
        "and tailored torso fit on the model, showcasing crisp textile grain, print or embroidery sharpness, "
        "stitching, and natural fabric folds with shallow depth of field",
    ),
    (
        "Close-Up · Editorial Portrait",
        "tight upper-torso close-up fashion portrait of the model turned slightly at a three-quarter angle, "
        "focusing closely on the neckline, garment tailoring, fabric drape, and subtle material sheen "
        "in soft studio rim lighting",
    ),
    (
        "Close-Up · Tailoring Detail",
        "close-up lookbook craftsmanship shot capturing the garment's sleeve tailoring, front placket, "
        "pocket or hem stitching, and rich fabric texture as worn on the model against softly blurred depth",
    ),
]

_FLAT_LAY_SURFACE_MAP: dict[str, str] = {
    "studio_white": "clean matte pure white (#FFFFFF) studio flat-lay surface with soft diffused shadow",
    "warm_studio": "warm cream linen and travertine flat-lay surface with soft directional daylight",
    "warm_cream": "soft warm ivory studio surface with gentle natural window-light shadows",
    "neutral_gray": "clean light neutral gray (#F1F5F9) matte catalog studio surface",
    "urban_street": "minimalist architectural smooth stone flat-lay surface in soft natural daylight",
    "outdoor_park": "warm natural wood and soft linen flat-lay surface with gentle golden daylight",
    "minimalist_concrete": "modern architectural concrete loft tabletop surface with soft natural light",
    "cafe_editorial": "warm oak and travertine editorial surface with soft sunlit window shadows",
}

_FLAT_LAY_VARIATIONS: list[tuple[str, str]] = [
    (
        "Flat-Lay · Neatly Styled",
        "overhead 90-degree top-down flat-lay commercial product photograph of the exact uploaded garment "
        "laid completely flat and neatly styled with symmetrical sleeves and crisp collar alignment",
    ),
    (
        "Flat-Lay · Natural Drape",
        "overhead 90-degree bird's-eye flat-lay e-commerce photograph of the exact uploaded garment "
        "laid flat with subtle natural fabric folds and relaxed sleeve styling showing authentic textile weight",
    ),
    (
        "Flat-Lay · Editorial Angle",
        "overhead top-down editorial flat-lay photograph of the exact uploaded garment arranged neatly at "
        "a subtle artistic angle with soft directional studio shadows emphasizing weave and seams",
    ),
    (
        "Flat-Lay · Crisp Packshot",
        "top-down catalog flat-lay product photograph of the exact uploaded garment neatly spread flat in "
        "centered framing, showcasing full garment silhouette, buttons, prints, and true color fidelity",
    ),
]


def _build_close_up_slot(
    *,
    model_category: str,
    scene_id: str,
    custom_notes: Optional[str],
    has_secondary_garment: bool,
    has_custom_model_ref: bool,
    rng: random.Random,
) -> ClothingBatchSlot:
    cat_key = model_category if model_category in MODEL_CATEGORIES else "female"
    notes = (custom_notes or "").strip()
    is_custom_scene = scene_id == "custom"
    scene_desc = SCENE_DESCRIPTIONS.get(scene_id, SCENE_DESCRIPTIONS["studio_white"])
    label, close_up_desc = rng.choice(_CLOSE_UP_VARIATIONS)

    env_line = (
        f"Set against the following custom environment softly blurred in the background: {notes}."
        if is_custom_scene and notes
        else f"Set against a softly blurred {scene_desc}."
    )
    ref_note = (
        "Use both uploaded garment views accurately for collar, seam, and texture details."
        if has_secondary_garment
        else "Match the exact garment from the reference photo."
    )

    def _assemble(desc_for_model: str, lock_note: Optional[str]) -> str:
        parts = [
            f"Commercial fashion e-commerce {close_up_desc}, featuring {desc_for_model}.",
            ref_note,
            GARMENT_LOCK_RULES,
            env_line,
            "Crisp macro fabric clarity, realistic skin and textile micro-texture, balanced studio lighting.",
        ]
        if lock_note:
            parts.append(lock_note)
        if not is_custom_scene and notes:
            parts.append(f"Additional styling direction: {notes}.")
        return " ".join(parts)

    base_model_desc = (
        "the exact person/model shown in the custom model reference image, keeping their facial identity and natural build"
        if has_custom_model_ref
        else MODEL_CATEGORIES[cat_key]
    )
    prompt = _assemble(base_model_desc, None)
    locked_prompt = None if has_custom_model_ref else _assemble(_LOCKED_MODEL_DESC, _LOCKED_MODEL_INSTRUCTION)
    return ClothingBatchSlot(
        prompt=prompt,
        label=label,
        slot_type="close_up",
        uses_model=True,
        locked_prompt=locked_prompt,
    )


def _build_flat_lay_slot(
    *,
    scene_id: str,
    custom_notes: Optional[str],
    has_secondary_garment: bool,
    rng: random.Random,
) -> ClothingBatchSlot:
    notes = (custom_notes or "").strip()
    is_custom_scene = scene_id == "custom"
    surface_desc = _FLAT_LAY_SURFACE_MAP.get(scene_id, _FLAT_LAY_SURFACE_MAP["studio_white"])
    label, flat_lay_desc = rng.choice(_FLAT_LAY_VARIATIONS)

    surface_line = (
        f"Place the laid-out garment on a flat surface matching this environment aesthetic: {notes}."
        if is_custom_scene and notes
        else f"Place the garment neatly on a {surface_desc}."
    )
    multi_garment_note = (
        "If two complementary garments (such as top and bottom) are provided, arrange them neatly together as a cohesive flat-lay outfit; "
        "if front and back views of a single garment are provided, display the clean front flat-lay view."
        if has_secondary_garment
        else "Display the exact uploaded garment cleanly from above."
    )

    parts = [
        f"{flat_lay_desc}.",
        "Pure garment-only flat-lay photography: NO human model, NO mannequin, NO hanger, and NO hands in the frame.",
        multi_garment_note,
        GARMENT_LOCK_RULES,
        surface_line,
        "High-resolution commercial e-commerce flat-lay photography, crisp focus across the entire garment, accurate color fidelity.",
    ]
    if not is_custom_scene and notes:
        parts.append(f"Additional styling direction: {notes}.")

    return ClothingBatchSlot(
        prompt=" ".join(parts),
        label=label,
        slot_type="flat_lay",
        uses_model=False,
        locked_prompt=None,
    )


def _build_on_model_slot(
    *,
    workflow: str,
    model_category: str,
    framing: str,
    pose: str,
    scene_id: str,
    custom_notes: Optional[str],
    has_secondary_garment: bool,
    has_custom_model_ref: bool,
    is_follow_up: bool,
    angle_hint: str = "",
) -> ClothingBatchSlot:
    prompt, base_summary = build_clothing_prompt(
        workflow=workflow,
        model_category=model_category,
        framing=framing,
        pose=pose,
        scene_id=scene_id,
        custom_notes=custom_notes,
        has_secondary_garment=has_secondary_garment,
        has_custom_model_ref=has_custom_model_ref,
    )
    if angle_hint:
        prompt = f"{prompt} {angle_hint}"

    locked_prompt: Optional[str] = None
    if is_follow_up and not has_custom_model_ref:
        locked_prompt, _ = build_clothing_prompt(
            workflow=workflow,
            model_category=model_category,
            framing=framing,
            pose=pose,
            scene_id=scene_id,
            custom_notes=custom_notes,
            has_secondary_garment=has_secondary_garment,
            has_custom_model_ref=has_custom_model_ref,
            model_desc_override=_LOCKED_MODEL_DESC,
            model_lock_note=_LOCKED_MODEL_INSTRUCTION,
        )
        if angle_hint:
            locked_prompt = f"{locked_prompt} {angle_hint}"

    framing_label = {
        "full_body": "Full Body",
        "three_quarter": "3/4 Lookbook",
        "upper_body": "Upper Body",
    }.get(framing, framing.replace("_", " ").title())
    pose_label = pose.replace("_", " ").title()
    return ClothingBatchSlot(
        prompt=prompt,
        label=f"{base_summary} · {framing_label} · {pose_label}",
        slot_type="on_model",
        uses_model=True,
        locked_prompt=locked_prompt,
    )


def build_clothing_batch_plan(
    *,
    num_images: int = 1,
    workflow: str,
    model_category: str = "female",
    framing: str = "three_quarter",
    pose: str = "standing_front",
    scene_id: str = "studio_white",
    custom_notes: Optional[str] = None,
    has_secondary_garment: bool = False,
    has_custom_model_ref: bool = False,
    seed: Optional[int] = None,
) -> tuple[list[ClothingBatchSlot], str]:
    """Build per-image shot specifications for batch clothing shoots.

    For ``flat_lay_to_model`` with ``num_images > 1``:
      - Slot 0 is always an on-model front-visible hero shot (establishing the locked model).
      - Remaining slots are randomized across distinct poses/framings, close-up detail shots
        on the same locked model, and a pure flat-lay product shot (with no model).
    """
    count = max(1, min(4, int(num_images or 1)))
    wf = workflow if workflow in SUPPORTED_WORKFLOWS else "flat_lay_to_model"
    rng = random.Random(seed) if seed is not None else random.SystemRandom()

    if wf != "flat_lay_to_model":
        base_prompt, base_summary = build_clothing_prompt(
            workflow=wf,
            model_category=model_category,
            framing=framing,
            pose=pose,
            scene_id=scene_id,
            custom_notes=custom_notes,
            has_secondary_garment=has_secondary_garment,
            has_custom_model_ref=has_custom_model_ref,
        )
        slot_type = "ghost" if wf == "ghost_mannequin" else "backdrop"
        hints = list(_VARIATION_HINTS[1:])
        rng.shuffle(hints)
        selected_hints = [""] + hints[: max(0, count - 1)]
        slots = [
            ClothingBatchSlot(
                prompt=base_prompt + selected_hints[i],
                label=f"{base_summary} · Take {i + 1}" if count > 1 else base_summary,
                slot_type=slot_type,
                uses_model=(wf == "backdrop_cleanup"),
            )
            for i in range(count)
        ]
        return slots, base_summary

    # Single-image Model Shoot: strictly follow the user's exact framing & pose.
    if count == 1:
        single_prompt, base_summary = build_clothing_prompt(
            workflow=wf,
            model_category=model_category,
            framing=framing,
            pose=pose,
            scene_id=scene_id,
            custom_notes=custom_notes,
            has_secondary_garment=has_secondary_garment,
            has_custom_model_ref=has_custom_model_ref,
        )
        return [
            ClothingBatchSlot(
                prompt=single_prompt,
                label=base_summary,
                slot_type="on_model",
                uses_model=True,
            )
        ], base_summary

    # Multi-image Model Shoot (2..4):
    # Slot 0 is always a front-visible on-model hero shot so the model's face & build are established.
    hero_framing = rng.choice(["full_body", "three_quarter"])
    hero_pose = rng.choice(_FRONT_MULTI_POSE_POOL)
    _, base_summary = build_clothing_prompt(
        workflow=wf,
        model_category=model_category,
        framing=hero_framing,
        pose=hero_pose,
        scene_id=scene_id,
        custom_notes=custom_notes,
        has_secondary_garment=has_secondary_garment,
        has_custom_model_ref=has_custom_model_ref,
    )

    angle_hints = list(_ON_MODEL_ANGLE_HINTS)
    rng.shuffle(angle_hints)

    hero_slot = _build_on_model_slot(
        workflow=wf,
        model_category=model_category,
        framing=hero_framing,
        pose=hero_pose,
        scene_id=scene_id,
        custom_notes=custom_notes,
        has_secondary_garment=has_secondary_garment,
        has_custom_model_ref=has_custom_model_ref,
        is_follow_up=False,
        angle_hint=angle_hints[0],
    )

    # Pick a distinct second on-model framing & pose (honor back_view if requested or secondary garment present).
    other_framings = [f for f in _ON_MODEL_FRAMING_POOL if f != hero_framing]
    second_framing = rng.choice(other_framings)
    other_poses = [p for p in _FRONT_MULTI_POSE_POOL if p != hero_pose]
    if pose == "back_view":
        second_pose = "back_view"
    else:
        if has_secondary_garment:
            other_poses.append("back_view")
        second_pose = rng.choice(other_poses)

    second_model_slot = _build_on_model_slot(
        workflow=wf,
        model_category=model_category,
        framing=second_framing,
        pose=second_pose,
        scene_id=scene_id,
        custom_notes=custom_notes,
        has_secondary_garment=has_secondary_garment,
        has_custom_model_ref=has_custom_model_ref,
        is_follow_up=True,
        angle_hint=angle_hints[1],
    )

    close_up_slot = _build_close_up_slot(
        model_category=model_category,
        scene_id=scene_id,
        custom_notes=custom_notes,
        has_secondary_garment=has_secondary_garment,
        has_custom_model_ref=has_custom_model_ref,
        rng=rng,
    )

    flat_lay_slot = _build_flat_lay_slot(
        scene_id=scene_id,
        custom_notes=custom_notes,
        has_secondary_garment=has_secondary_garment,
        rng=rng,
    )

    if count == 2:
        if pose == "back_view":
            follow_ups = [second_model_slot]
        else:
            follow_ups = [rng.choice([second_model_slot, close_up_slot])]
    elif count == 3:
        if pose == "back_view":
            follow_ups = [second_model_slot, rng.choice([close_up_slot, flat_lay_slot])]
        else:
            follow_ups = rng.sample([second_model_slot, close_up_slot, flat_lay_slot], 2)
    else:
        # 4 images: always 2 distinct on-model shots + 1 close-up + 1 flat-lay, in randomized order.
        follow_ups = [second_model_slot, close_up_slot, flat_lay_slot]

    rng.shuffle(follow_ups)
    return [hero_slot, *follow_ups], base_summary


def build_clothing_batch_prompts(
    *,
    num_images: int = 1,
    workflow: str,
    model_category: str = "female",
    framing: str = "three_quarter",
    pose: str = "standing_front",
    scene_id: str = "studio_white",
    custom_notes: Optional[str] = None,
    has_secondary_garment: bool = False,
    has_custom_model_ref: bool = False,
) -> tuple[list[str], str, list[str]]:
    """Build per-image prompts for batch clothing shoots while staying inside the chosen workflow."""
    slots, base_summary = build_clothing_batch_plan(
        num_images=num_images,
        workflow=workflow,
        model_category=model_category,
        framing=framing,
        pose=pose,
        scene_id=scene_id,
        custom_notes=custom_notes,
        has_secondary_garment=has_secondary_garment,
        has_custom_model_ref=has_custom_model_ref,
    )
    return [s.prompt for s in slots], base_summary, [s.label for s in slots]
