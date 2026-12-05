# ticube

A local-first client for practicing test questions, featuring support for various question formats and a comprehensive verification mechanism. The concept stems from:
- Personal study habits.
- Systematic review and offline access to knowledge.
- Platform independence.
- Immersive learning.

For detailed features, see [TODO](./TODO.md)

## Usage

## Development

Toolchain versions are pinned; `task` refuses to run with a different pnpm.

| Tool | Version |
| --- | --- |
| Go | 1.26.0 |
| Node | 24.20.0 |
| pnpm | 12.16.1 |
| [Task](https://taskfile.dev) | latest |

Install the toolchain, then let the first task pull the rest:

```sh
corepack enable && corepack prepare pnpm@12.16.1 --activate
task install:frontend:deps
```

| Task | Does |
| --- | --- |
| `task dev` | Runs with hot reload for both sides |
| `task build` | Builds a production binary into `src/bin/` |
| `task build:dev` | Same, with the development frontend bundle |
| `task package` | Wraps a production build into an installer |
| `task run` | Runs the built binary |

Run the tests directly; there is no task for them:

```sh
cd src && go test ./...
cd src/frontend && pnpm build
```

Two details that catch newcomers:

- **Bindings are generated, not committed.** `frontend/bindings/` is written by `task generate:bindings` on every build. After changing what the backend exposes, run that task before `pnpm build` in the frontend, or the frontend will not compile.
- **Configuration is documented by schema.** `data/conf/*.json` ships with a matching schema under `data/conf/schema/`; a new field belongs in both, and the file is validated at start up.

Where to go next:

- [Project structure](./docs/ref/project-structure.md)
- [Backend rules](./docs/ref/backend-rules.md)
- [Frontend rules](./docs/ref/frontend-rules.md)
- [Feature notes](./docs/feature/)

## Contributing

Currently, customization through a fork is the only recommended approach; contributions are not accepted.

## License

[MIT](./LICENSE)
