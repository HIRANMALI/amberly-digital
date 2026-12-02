import asyncio
import os
import sys
import dotenv

# Load environment variables from apps/api/.env
dotenv.load_dotenv()

from core.api.agnes_video import AgnesVideoAPI

async def main():
    api_key = os.environ.get("AGNES_API_KEY")
    if not api_key:
        print("[!] ERROR: AGNES_API_KEY not found in apps/api/.env")
        sys.exit(1)

    masked_key = f"{api_key[:8]}...{api_key[-4:]}" if len(api_key) > 12 else "***"
    print("=" * 60)
    print("  Agnes AI Video Generation Test")
    print("=" * 60)
    print(f"API Key: {masked_key}")
    print("Model:   agnes-video-2.5 (Paid Tier)")
    print("Duration: 5s (Size: 720P, 16:9)")
    print("-" * 60)

    api = AgnesVideoAPI(
        api_key=api_key,
        model="agnes-video-2.5",
        default_duration=5
    )

    test_prompt = "A majestic glowing waterfall in an enchanted forest at night, cinematic lighting"
    print(f"[1/2] Submitting prompt to Agnes AI:\n      \"{test_prompt}\"")

    try:
        video_id = await api.submit_video(
            prompt=test_prompt,
            duration=5,
            width=1024,
            height=576
        )
        print(f"[✓] Task successfully submitted! Task ID: {video_id}")
    except Exception as e:
        print(f"\n[✗] Video submission failed: {e}")
        return

    print("\n[2/2] Polling generation status...")
    def on_progress(status, progress, curl_cmd):
        print(f"      -> Status: {status} | Progress: {progress}%")

    try:
        output = await api.wait_for_video(video_id, progress_callback=on_progress)
        print("=" * 60)
        print("🎉 SUCCESS! Video generated successfully!")
        print(f"Video URL: {output.data}")
        print("=" * 60)
    except Exception as e:
        print(f"\n[✗] Polling failed or generation error: {e}")

if __name__ == "__main__":
    asyncio.run(main())
