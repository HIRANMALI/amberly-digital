"""Server-side prompt templates and presets for AI Clothing Photoshoot."""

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
        "the exact person/model shown in the custom model reference image, keeping their facial identity and natural build"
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
    if not is_custom_scene and notes:
        parts.append(f"Additional styling direction: {notes}.")

    summary_cat = {
        "kids_girl": "Kids · Girl",
        "kids_boy": "Kids · Boy",
    }.get(cat_key, cat_key.title())
    summary = f"On-Model ({summary_cat}) · {scene_label}"
    return " ".join(parts), summary


_FRONT_MULTI_POSE_POOL = [
    "standing_front",
    "three_quarter_turn",
    "casual",
    "walking",
    "seated",
]

_VARIATION_HINTS: list[str] = [
    "",
    " Subtle editorial lighting variation with crisp edge definition and distinct natural framing.",
    " Soft directional studio fill variation highlighting fabric drape and texture depth.",
    " Crisp high-key studio lighting variation with natural shadow balance and clean silhouette.",
]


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
    count = max(1, min(4, int(num_images or 1)))
    wf = workflow if workflow in SUPPORTED_WORKFLOWS else "flat_lay_to_model"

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
        prompts = [
            base_prompt + (_VARIATION_HINTS[i % len(_VARIATION_HINTS)] if i > 0 else "")
            for i in range(count)
        ]
        labels = [f"{base_summary} · Take {i + 1}" if count > 1 else base_summary for i in range(count)]
        return prompts, base_summary, labels

    start_pose = pose if pose in POSE_DESCRIPTIONS else "standing_front"
    pose_order: list[str] = [start_pose]
    pool = list(_FRONT_MULTI_POSE_POOL)
    if has_secondary_garment and "back_view" not in pose_order:
        pool.insert(1, "back_view")
    for p in pool:
        if p not in pose_order:
            pose_order.append(p)
        if len(pose_order) >= count:
            break

    prompts: list[str] = []
    labels: list[str] = []
    base_summary = ""
    for i in range(count):
        slot_pose = pose_order[i % len(pose_order)]
        slot_prompt, slot_summary = build_clothing_prompt(
            workflow=wf,
            model_category=model_category,
            framing=framing,
            pose=slot_pose,
            scene_id=scene_id,
            custom_notes=custom_notes,
            has_secondary_garment=has_secondary_garment,
            has_custom_model_ref=has_custom_model_ref,
        )
        if i == 0:
            base_summary = slot_summary
        pose_title = slot_pose.replace("_", " ").title()
        prompts.append(slot_prompt)
        labels.append(f"{slot_summary} · {pose_title}" if count > 1 else slot_summary)

    return prompts, base_summary, labels
