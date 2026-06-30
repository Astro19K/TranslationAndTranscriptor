# Audio Transcript XBlock

This is a custom Open edX XBlock that provides an interactive, audiobook-style player for course content. It is powered by [Able Player](https://github.com/ableplayer/ableplayer) and natively supports interactive transcripts (highlighting text as audio plays) and multi-language track switching without relying on external, on-the-fly translation APIs.

## Features

* **Interactive Transcripts:** Text highlights as the audio plays. Students can click on any sentence in the transcript to jump the audio exactly to that timestamp.
* **Language Selector:** Supports multiple `.vtt` caption tracks. When a student switches the language, the transcript automatically updates.
* **Accessible:** Built on Able Player, ensuring full screen-reader compatibility and keyboard navigation.

---

## 🚀 Installation for Tutor

If you are running a local Open edX Tutor development environment, you can install this XBlock directly into your LMS and CMS containers.

1. Copy this repository into your containers:
   ```bash
   docker cp xblock-audio-transcript tutor_dev-lms-1:/openedx/xblock-audio-transcript
   docker cp xblock-audio-transcript tutor_dev-cms-1:/openedx/xblock-audio-transcript
   ```

2. Fix permissions:
   ```bash
   docker exec -u root tutor_dev-lms-1 chown -R 1000:1000 /openedx/xblock-audio-transcript
   docker exec -u root tutor_dev-cms-1 chown -R 1000:1000 /openedx/xblock-audio-transcript
   ```

3. Install the XBlock:
   ```bash
   docker exec tutor_dev-lms-1 bash -c "source /openedx/venv/bin/activate && pip install -e /openedx/xblock-audio-transcript"
   docker exec tutor_dev-cms-1 bash -c "source /openedx/venv/bin/activate && pip install -e /openedx/xblock-audio-transcript"
   ```

4. Restart your containers for the plugins to take effect:
   ```bash
   docker restart tutor_dev-lms-1 tutor_dev-cms-1
   ```

---

## ⚙️ Enabling the XBlock in Studio

Before you can add the widget to a course, you must explicitly enable it in the course's Advanced Settings.

1. Log into Studio and open your course.
2. In the top navigation bar, click **Settings** > **Advanced Settings**.
3. Scroll down to the **Advanced Module List** field.
4. Add `"audio_transcript"` to the list. For example, if it's currently empty, it should look like this:
   ```json
   [
       "audio_transcript"
   ]
   ```
5. Click the "Save Changes" button that appears at the bottom of the screen.

---

## 🛠️ Usage Instructions

Once enabled, you can add the player to any unit.

1. In Studio, go to **Content** > **Outline** and click into the Unit where you want the player.
2. Under "Add New Component", click **Advanced**.
3. Select **Audio Transcript**.
4. Click **Edit** on the newly created block.
5. In the settings modal, paste the URLs to your media files:
   * **Audio File URL:** The direct URL to your `.mp3` file.
   * **English Transcript URL:** The direct URL to your English `.vtt` file.
   * **Spanish Transcript URL:** The direct URL to your Spanish `.vtt` file.
6. Click **Save**. 

> **Note on Media Hosting:** In Open edX, you can upload your `.mp3` and `.vtt` files directly to the course via **Content** > **Files & Uploads**. Once uploaded, click the "Studio" or "Web" link to get the direct URL to paste into the XBlock settings.
