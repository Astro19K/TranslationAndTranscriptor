# AI Audiobook Reader XBlock

A custom Open edX XBlock that turns any text-based course unit into an interactive audiobook. It reads unit content aloud using the browser's built-in Text-to-Speech engine, highlights paragraphs as they are read, and provides on-the-fly page translation for international learners — with no audio files, no uploads, and no configuration required from the instructor.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🔊 **Read Aloud** | Reads all unit paragraphs and headings aloud automatically |
| ✏️ **Paragraph Highlighting** | Highlights and scrolls to the currently spoken paragraph |
| 🌐 **Page Translation** | Translates the entire unit page via Google Translate (25 languages) |
| 💾 **Persistence** | Language, speed, pitch, and voice are remembered across units in the same session |
| ⚙️ **Voice Controls** | Adjustable reading speed, pitch, and voice selection — hidden by default |
| 🧠 **Smart Scoping** | Only reads course unit content — skips navigation, headers, and footers |
| 🖱️ **Click-to-Jump** | Click any paragraph while reading to jump the reader to that position |
| ⌨️ **Keyboard Shortcuts** | `Space` to play/pause, `Escape` to stop — standard media player UX |
| ♿ **Accessibility** | Full ARIA labels, roles, and `aria-live` regions for screen reader compatibility |
| 🎨 **Native UI** | Styled to match Open edX's own design language — does not look out of place |

---

## 🏗️ Architecture

This XBlock requires **no audio files, no VTT files, and no instructor configuration.**

- **Frontend (Student View):** A JavaScript engine hooks into the browser's native `window.speechSynthesis` API, finds readable elements within the course unit container, and reads them sequentially with paragraph-level highlighting. A 10-second heartbeat timer (`pause/resume`) works around Chrome's known 15-second TTS cutoff bug.
- **Translation:** The Google Translate widget is injected into the page and driven programmatically via the language picker. Language, speed, pitch, and voice selection are stored in `sessionStorage` (not cookies) so they persist across unit navigation within the same tab without affecting Studio or other pages.
- **Backend (Python):** A standard Open edX XBlock. The Python class requires no fields or instructor configuration. The `student_view` loads the HTML, CSS, and JS fragments and serves them.
- **Multi-Instance Safe:** All DOM queries are scoped to each XBlock's own element subtree using `data-ai-id` attributes instead of global `id` attributes, so multiple instances on the same page work independently.

### Known Limitation & Roadmap

The `window.speechSynthesis` API relies on voice packs installed on the user's device. For common Western languages (English, Spanish, French, German, Portuguese, Italian) this works well. For non-Latin scripts (Chinese, Japanese, Russian, Arabic), the user's OS must have the relevant language pack installed.

**Planned upgrade:** Replace `window.speechSynthesis` with a self-hosted [Piper TTS](https://github.com/rhasspy/piper) Docker service. Piper produces natural-sounding neural voices for 20+ languages, runs as a container alongside Tutor, and uses server-side caching so that frequently read content is served instantly — making it viable for thousands of simultaneous users at zero API cost.

---

## 🚀 Installation (Tutor / Docker)

Run these commands from the directory **containing** the `xblock-audio-transcript` folder (i.e., your workspace root).

### 1. Copy the XBlock into the containers

```bash
docker exec tutor_dev-lms-1 rm -rf /openedx/xblock-audio-transcript
docker exec tutor_dev-cms-1 rm -rf /openedx/xblock-audio-transcript
docker cp xblock-audio-transcript tutor_dev-lms-1:/openedx/xblock-audio-transcript
docker cp xblock-audio-transcript tutor_dev-cms-1:/openedx/xblock-audio-transcript
```

### 2. Install the XBlock in editable mode

> ⚠️ This step is required every time you deploy. Skipping it causes the XBlock to disappear from Studio's Advanced component list.

```bash
docker exec tutor_dev-lms-1 pip install -e /openedx/xblock-audio-transcript
docker exec tutor_dev-cms-1 pip install -e /openedx/xblock-audio-transcript
```

### 3. Restart the containers

```bash
docker restart tutor_dev-lms-1 tutor_dev-cms-1
```

---

## ⚙️ Enabling the XBlock in a Course

This is a **one-time, per-course** setting.

1. Log into **Studio** and open your course.
2. Go to **Settings → Advanced Settings**.
3. Find the **Advanced Module List** field and add `"audio_transcript"`:
   ```json
   ["audio_transcript"]
   ```
4. Click **Save Changes**.

The green **Advanced** button will now appear in the "Add New Component" toolbar in any Unit editor.

---

## ➕ Adding the XBlock to a Unit

1. In Studio, open a **Unit**.
2. Click **Advanced** in the "Add New Component" toolbar.
3. Select **Audio Transcript**.
4. Click **Publish**.

The AI Audiobook Reader widget will appear at the bottom of the unit on the student-facing LMS page.

---

## 🔄 Deploying Updates

After making any changes to the XBlock source files:

```bash
docker exec tutor_dev-lms-1 rm -rf /openedx/xblock-audio-transcript
docker exec tutor_dev-cms-1 rm -rf /openedx/xblock-audio-transcript
docker cp xblock-audio-transcript tutor_dev-lms-1:/openedx/xblock-audio-transcript
docker cp xblock-audio-transcript tutor_dev-cms-1:/openedx/xblock-audio-transcript
docker exec tutor_dev-lms-1 pip install -e /openedx/xblock-audio-transcript
docker exec tutor_dev-cms-1 pip install -e /openedx/xblock-audio-transcript
docker restart tutor_dev-lms-1 tutor_dev-cms-1
```

Then in Studio: **Edit the block → Save → Publish**, and hard-refresh the LMS page (`Ctrl+Shift+R`) to bust the cache.

---

## 📁 Project Structure

```
xblock-audio-transcript/
├── audio_transcript/
│   ├── audio_transcript.py          # XBlock Python class
│   └── static/
│       ├── html/
│       │   ├── audio_transcript.html  # Student view template
│       │   └── studio_edit.html       # Studio editor template
│       ├── css/
│       │   └── audio_transcript.css   # Widget styles (native Open edX theme)
│       └── js/
│           ├── audio_transcript.js    # TTS engine, translation, controls
│           └── studio_edit.js         # Studio editor JS
├── deploy.ps1                         # Windows deploy helper script
├── setup.py
└── README.md
```
