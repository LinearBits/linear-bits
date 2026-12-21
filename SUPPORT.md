# Getting help with LinearBits Platform

| You need | Go to |
| --- | --- |
| Help with a setup error | [README troubleshooting](README.md#troubleshooting), then [Development troubleshooting](docs/DEVELOPMENT.md#troubleshooting) |
| To find the right guide | [Documentation index](docs/README.md) |
| To report a bug or suggest a feature | [Choose a report type](https://github.com/LinearBits/linear-bits/issues/new/choose) |
| To report a vulnerability | [Security policy](SECURITY.md), privately |

For other setup questions, search [existing issues](https://github.com/LinearBits/linear-bits/issues) and [the contribution guide](CONTRIBUTING.md). If a step is missing or unclear, [request a walkthrough](https://github.com/LinearBits/linear-bits/issues/new?template=documentation.yml).

## Report a problem

[Choose a report type](https://github.com/LinearBits/linear-bits/issues/new/choose) for a new issue and include the following.

- The workspace, page or API, and the role and configuration you used.
- Steps someone else can repeat, the actual result and what you expected.
- A version, commit or article link if available. `git rev-parse HEAD` prints the commit.
- For a local stack, how you started it and the relevant lines from `.local/community/*.log` or `.local/logs/pad-api.log`. With `make start` running, `make learn-doctor` reports which services are ready.

Use synthetic examples. Remove credentials, personal information and private URLs from logs and screenshots.

## Sensitive reports

Follow the [security policy](SECURITY.md) to report vulnerabilities privately. Keep details out of issues and pull requests. For harassment or other conduct concerns, see the [code of conduct](CODE_OF_CONDUCT.md).
