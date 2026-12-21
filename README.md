# Fundarrit

A private Faroese meeting notebook for ChatGPT Sites, by [Vitlíkisstovan](https://vitlikisstovan.fo/). This repository is an implementation reference. The [reference page](https://gitgunnl.github.io/fundarrit/) accepts no recordings.

## Build a personal copy

Create a new **private** static ChatGPT Site. Copy the four files in `app/` unchanged into its static root. Serve index.html on HTTPS. Keep the MIT notice, Faroese wording and discreet footer. Check that the page loads, the recording and import controls work, and the Site is private before sharing its link with its owner. Never publish their meeting data.

## Audio workflow

Use recording with permission or choose a local audio file. Save the recording before leaving the page. Copy the Faroese instructions and attach the audio yourself in ChatGPT Work with GPT-6.3 Astra selected where available. Paste the four-field JSON response back into the notebook. Verify the draft against the audio. For long meetings, process shorter sections separately. Access and usage limits vary.

This static implementation has no transcription server, API keys, telemetry or automatic upload. It keeps saved text in the current browser only. It cannot guarantee background recording or sync between devices. Anyone with access to that browser profile could read saved text. Clearing site data can erase it. Account data controls apply separately to files sent to ChatGPT. Use only non-confidential material with everyone's permission.

[ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites) · [Audio Understanding](https://help.openai.com/en/articles/20001743-analyze-uploaded-audio-with-audio-understanding)
