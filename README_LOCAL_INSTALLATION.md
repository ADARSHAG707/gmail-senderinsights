# Gmail SenderInsights – Local Installation Guide

This document explains how to install and run the **Gmail SenderInsights** Chrome extension locally using Developer Mode.

This method is intended for **development, testing, and evaluation purposes**.

---

## Prerequisites

- Google Chrome (latest version recommended)
- A Google account with Gmail access
- Basic familiarity with Chrome extensions

---

## Project Structure

Ensure the extracted project folder has the following structure:

gmail-senderinsights/
├── manifest.json
├── content.js
├── background.js
├── popup.html (if present)
├── icons/
│ ├── icon16.png
│ ├── icon48.png
│ └── icon128.png

---

## Installation Steps (Local)

1. Download the project as a ZIP file or clone the GitHub repository.
2. Extract the ZIP file to a local directory.
3. Open Google Chrome and navigate to: chrome://extensions
4. Enable **Developer Mode** using the toggle in the top-right corner.
5. Click **Load unpacked**.
6. Select the extracted `gmail-senderinsights` project folder.
7. The extension will now appear in the extensions list.

---

## Running the Extension

1. Open Gmail:

2. Hover over any sender email in the inbox.

3. A **Sender Insights hover card** will appear displaying:
- Engagement score
- Email frequency
- Storage usage
- View rate

4. Keyboard shortcuts:
- Press **` (backtick)** → Open actions menu
- Press **1** → View unread emails from sender
- Press **2** → Create Gmail filter for sender
- Press **3** → View all emails from sender

---

## Notes & Limitations

- This extension is designed to run in **Developer Mode**.
- It is not published on the Chrome Web Store.
- Gmail API access is restricted to development/testing due to OAuth verification requirements.
- No additional testers are required for local usage.

---

## Troubleshooting

- If changes do not reflect, reload the extension from `chrome://extensions`.
- If the hover card does not appear, refresh the Gmail tab.
- Ensure the correct folder (not a parent folder) is selected when loading unpacked.

---

## Uninstallation

1. Go to: chrome://extension
2. Locate **Gmail SenderInsights**
3. Click **Remove**

---

## License

This project is provided for educational and evaluation purposes.







