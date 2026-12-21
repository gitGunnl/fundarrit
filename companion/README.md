# Stutt Sagt · Optional desktop companion

This experiment uses a local exchange folder and the installed Codex CLI. The browser never receives your ChatGPT credentials. The script runs only in an open terminal. It does not start a web server, install a service or read login tokens.

**Only use nonconfidential recordings with everyone's permission.** The prompt and WAV files go to OpenAI after confirmation. This uses your account’s Codex allowance. Check limits and any automatic credit purchases before use. The script cannot enforce a spending cap. Codex performs its own account and service communications and may keep logs. Use a trusted, standard Codex installation with no custom routing, proxy or hooks. This is not offline processing.

## Run on macOS or Linux

1. Use a desktop browser with a writable directory picker, such as Chrome. Install Python 3.10+ and the official Codex CLI. Sign in with ChatGPT, then check `codex login status`. Astra access is required. API key accounts are rejected.
2. Download the repository ZIP, extract it and open Terminal in the `companion` directory. Read `stuttsagt.py` before running it. Use a new private folder outside any synced location. For example, on the first run

   ```sh
   mkdir -m 700 "$HOME/StuttSagtLocal"
   python3 stuttsagt.py "$HOME/StuttSagtLocal"
   ```

   On subsequent runs use just the Python command. Run one copy only.
3. In your private Stutt Sagt site, select or record audio. Choose **Brúka Astra við Codex á telduni** and select that same folder. Grant access only to this dedicated directory.
4. Check the job folder, file count, duration, prompt and ChatGPT identity in Terminal. Type `SEND` and press Return to approve that entire job. Any other answer declines it. Keep the page and terminal open until the results arrive.
5. Check the transcript and decisions against the audio. Stop the companion with Ctrl+C. Stopping the browser wait alone does not stop uploads. Previously submitted audio cannot be recalled. Remove the job folders yourself when finished. They contain unencrypted audio, instructions and results, separate from browser storage.

## Limits

Tested on macOS with Codex CLI 0.179.0 using one 4.44-second synthetic English WAV and a Faroese prompt. This does not establish long-meeting accuracy, Linux support on a particular installation or availability for every plan. The experimental app-server protocol must confirm isolated threads without built-in tools or MCP, OpenAI as provider and GPT-6.3 Astra as model. No API key or alternate model fallback is provided.

Each lowercase `stuttsagt-<UUID>` folder contains 001.wav onward (mono PCM16 at 16 kHz, at most 10 minutes each). Write a nonempty request.json last with version 1, prompt and ordered files. Parts run independently in order. One atomic results.json contains results or an error. An error can follow successful uploads of earlier parts. A stopped job with no results will ask again at next launch. Decline stale jobs. No automatic retry after an error. Use a new job for a manual retry. If your CLI lacks the necessary features, use the site's manual ChatGPT Work workflow instead.
