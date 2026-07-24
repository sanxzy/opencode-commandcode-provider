# opencode-commandcode-provider

Command Code provider plugin for opencode.

## Installation

```sh
npm install opencode-commandcode-provider
```

## Configuration

Add the plugin and provider to your `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-commandcode-provider"],
  "provider": {
    "commandcode": {
      "npm": "opencode-commandcode-provider",
      "models": {}
    }
  }
}
```

Authenticate with one of:

- `COMMANDCODE_API_KEY`
- `provider.commandcode.options.apiKey`
- `~/.commandcode/auth.json`
- `~/.omp/agent/auth.json`
- `~/.pi/agent/auth.json`

Optional environment variables:

- `COMMANDCODE_API_BASE`
- `COMMANDCODE_MODELS_URL`
- `COMMANDCODE_CONTEXT_OVERRIDES_PATH`
