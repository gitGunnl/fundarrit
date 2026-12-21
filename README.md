# Stutt Sagt

A private Faroese meeting notebook for ChatGPT Sites, by [Vitlíkisstovan](https://vitlikisstovan.fo/). This repository is an implementation reference. The [reference page](https://gitgunnl.github.io/fundarrit/) accepts no recordings.

## Build a personal copy

Create a new **private** static ChatGPT Site. Use the public [source bundle](https://gitgunnl.github.io/fundarrit/source.txt) directly over HTTPS. Each divider names a file. Copy each file body unchanged to the static root. The same four files are in `app/`. The person requesting the app needs no GitHub account, clone, file download, access token or server setup. Serve index.html on HTTPS. Keep the MIT notice, Faroese wording and discreet footer. Check that the page loads, the recording and import controls work, and the Site is private before sharing its link with its owner. Never publish their meeting data.

## Recorder behavior

Use a scrolling 65-bar history of measured microphone levels. Show elapsed recording time excluding pauses. Warn about a muted microphone, three seconds of silence or very low input, and peaks near clipping. Keep status text usable with reduced motion. If vibration is supported and explicitly enabled, request one brief 25 ms pulse when sound returns after three quiet seconds, at most once per 15 seconds. Never play feedback through speakers. Request a screen wake lock when supported. Release the microphone, meter and wake lock on stop. Save the audio before leaving the page.

## Connection loss

Once loaded, the open tab records in memory. Capture, playback and local download have no network dependency. Keep the page open and the screen awake. Display an advisory when the browser reports offline, without disabling controls. A refresh, browser eviction or crash can lose unsaved audio. There is no automatic recovery after a reload. Download before switching apps. If a ChatGPT upload fails, check the conversation and retry with the saved file when connected.

## Audio workflow

Use recording with permission or choose a local audio file. Save the recording before leaving the page. Copy the Faroese instructions and attach the audio yourself in ChatGPT Work with GPT-6.3 Astra selected where available. Paste the four-field JSON response back into the notebook. Verify the draft against the audio. For long meetings, process shorter sections separately. Access and usage limits vary.

This static implementation has no transcription server, API keys, telemetry or automatic upload. It keeps saved text in the current browser only. It cannot guarantee background recording or sync between devices. Anyone with access to that browser profile could read saved text. Clearing site data can erase it. Account data controls apply separately to files sent to ChatGPT. Use only non-confidential material with everyone's permission.

[ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites) · [Audio Understanding](https://help.openai.com/en/articles/20001743-analyze-uploaded-audio-with-audio-understanding)
