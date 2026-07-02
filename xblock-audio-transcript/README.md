# Language and Audio Assistant XBlock

A custom Open edX XBlock that turns any text-based course unit into an interactive multilingual read-aloud page. It reads unit content aloud using the browser's built-in Text-to-Speech engine, highlights paragraphs as they are read, and provides on-the-fly page translation for international learners — with no audio files, no uploads, and no configuration required from the instructor.

---

## Features

| Feature | Description |
|---|---|
| Read Aloud | Reads all unit paragraphs and headings aloud automatically |
| Paragraph Highlighting | Highlights and scrolls to the currently spoken paragraph |
| Page Translation | Translates the entire unit page via Google Translate (25 languages) |
| Persistence | Selected language, reading speed, pitch, and voice are remembered across unit navigation within the same session |
| Voice Controls | Adjustable reading speed, pitch, and voice selection dropdown (hidden inside a collapsible settings panel) |
| Smart Scoping | Only reads course unit content — intelligently skips navigation, headers, footers, and the widget itself |
| Click-to-Jump | Click any paragraph while reading to immediately jump the TTS voice to that section |
| Keyboard Shortcuts | Press Space to play/pause, Escape to stop reading — standard media player UX |
| Accessibility | Full ARIA labels, roles, and aria-live regions for screen reader compatibility |
| Native UI | Overhauled to match Open edX's native design language (light theme, #0075b4 blue accents, clean borders) |

---

## Architecture and APIs Used

### 1. Audio Assistant XBlock (Active and Operational)
This XBlock requires no audio files, no VTT files, and no instructor configuration.

- **Text-to-Speech API (window.speechSynthesis)**: Standard client-side Web Speech API. Used to read readability elements sequentially. Includes a 10-second heartbeat check (pause/resume cycle) to prevent Chrome's known 15-second TTS audio cutoff bug.
- **Google Translate Element API**: Programmatically drives the Google Translate widget via the language picker.
- **State Management**: Chosen language and TTS parameters are stored in sessionStorage (instead of global cookies) to ensure preferences persist across unit transitions without bleeding into the Studio course editor or other domains.

### 2. Video Transcript XBlock (Experimental / Roadmapped)
An experimental block was drafted to add auto-transcription for videos:
- **OpenAI Whisper ASR API (Self-Hosted)**: Runs locally in Tutor on port 9000 to transcribe video audio on first student load.
- **LibreTranslate API (Self-Hosted)**: Runs locally in Tutor on port 5000 to translate generated transcripts.
- **Video.js / YouTube IFrame APIs**: Integrated for synchronized video playback and click-to-seek scrolling cues.

---

## Current Status and Known Issues

### Audio Assistant XBlock
- **Status**: Fully Functional
- **Limitations**: TTS voice synthesis depends on language packs installed on the user's OS. Standard Western European languages work out of the box, but non-Latin characters (Chinese, Japanese, Russian) require users to have corresponding OS language packs downloaded on their local device.

### Video Transcript XBlock
- **Status**: Not Operational / Prototype Only
- **Issues Encountered**:
  1. **Dependency Conflicts**: Attempting to run yt-dlp for video extraction inside the Tutor containers required dependencies that upgraded urllib3, causing a version mismatch conflict with Django/OAuth libraries and crash-looping both the LMS and CMS.
  2. **RequireJS / AMD Asset Collisions**: Open edX Studio uses RequireJS, which conflicted with external libraries (Video.js and the Video.js YouTube plugin). Standard script tag loading threw Mismatched anonymous define() module errors, requiring complex runtime workarounds (window.define = undefined wrappers) to prevent editor interface block crashes.
  3. **YouTube Player Lifecycle Errors**: If the video URL field is left empty during initialization, the YouTube Player API throws Invalid video id script errors, crashing the Studio rendering wrapper.
- **Recommendation**: Do not deploy xblock-video-transcript in production. Keep it disabled. The roadmap suggests migrating to a pre-transcribed asset model or refactoring Video.js configurations inside Open edX's native static asset loader pipeline.

---

## Installation and Update Procedures (Tutor)

Run all commands from the directory containing the XBlock repository directories.

### Deploying the Audio Assistant XBlock
1. Copy the files into the LMS and CMS containers:
   ```bash
   docker exec tutor_dev-lms-1 rm -rf /openedx/xblock-audio-transcript
   docker exec tutor_dev-cms-1 rm -rf /openedx/xblock-audio-transcript
   docker cp xblock-audio-transcript tutor_dev-lms-1:/openedx/xblock-audio-transcript
   docker cp xblock-audio-transcript tutor_dev-cms-1:/openedx/xblock-audio-transcript
   ```
2. Re-install the XBlock in editable mode (necessary so Tutor registers metadata changes):
   ```bash
   docker exec tutor_dev-lms-1 pip install -e /openedx/xblock-audio-transcript
   docker exec tutor_dev-cms-1 pip install -e /openedx/xblock-audio-transcript
   ```
3. Restart the containers:
   ```bash
   docker restart tutor_dev-lms-1 tutor_dev-cms-1
   ```

### Deploying the Experimental Video Transcript XBlock (For Development and Tweaks)
To test or debug the experimental Video Transcript block, follow these additional setup commands.

WARNING: Running installations inside LMS/CMS containers can introduce library conflicts. Specifically, package upgrades like urllib3 will crash the Django and OAuth provider modules, causing Tutor to enter a crash loop. Ensure you have snapshotted or backed up your containers before testing this block.

To install:

1. Copy and install the module files:
   ```bash
   docker exec tutor_dev-lms-1 rm -rf /openedx/xblock-video-transcript
   docker exec tutor_dev-cms-1 rm -rf /openedx/xblock-video-transcript
   docker cp xblock-video-transcript tutor_dev-lms-1:/openedx/xblock-video-transcript
   docker cp xblock-video-transcript tutor_dev-cms-1:/openedx/xblock-video-transcript
   docker exec tutor_dev-lms-1 pip install -e /openedx/xblock-video-transcript
   docker exec tutor_dev-cms-1 pip install -e /openedx/xblock-video-transcript
   docker restart tutor_dev-lms-1 tutor_dev-cms-1
   ```

2. Start the self-hosted background services (running on the Tutor network `tutor_dev_default`):
   ```bash
   # Whisper ASR Service (Port 9000)
   docker run -d --name whisper --network tutor_dev_default -e ASR_MODEL=base -p 9000:9000 onerahmet/openai-whisper-asr-webservice:latest

   # LibreTranslate Service (Port 5000)
   docker run -d --name libretranslate --network tutor_dev_default -p 5000:5000 libretranslate/libretranslate --load-only en,es,fr,de,pt,it,nl,ru,uk,pl,ar,zh,ja,ko,id,tr,hi,vi
   ```

### Enabling the Modules in Studio
1. Log into Studio and open your course.
2. In the top navigation bar, click Settings -> Advanced Settings.
3. Scroll down to the Advanced Module List field.
4. Add the respective key name to the list.

WARNING: The Video Transcript module is currently experimental and not operational due to dependency and runtime clashes. Do not register "video_transcript" in production environments. Only register "video_transcript" if you are debugging or tweaking the code in a development workspace.

```json
[
    "audio_transcript",
    "video_transcript"
]
```

5. Click Save Changes. You can now add the component from the green Advanced button in any unit editor.
