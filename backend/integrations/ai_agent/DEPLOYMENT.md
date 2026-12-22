# Deployment Setup

## Tested Environment

- Ubuntu WSL
- Python 3.14.11
- Hermes Agent v1.0.4
- Existing OmniShop PostgreSQL database

## 1. Prepare Python

    uv python install 3.14
    uv venv ~/omnishop-hermes-env --python 3.14
    source ~/omnishop-hermes-env/bin/activate

## 2. Obtain Hermes Agent

    git clone --branch v1.0.4 --depth 1 --recurse-submodules \
      https://github.com/NousResearch/hermes-agent.git \
      ~/hermes-agent-source

## 3. Resolve Combined Dependencies

Run from the OmniShop backend directory.

    python -c "import tomllib,pathlib; p=pathlib.Path.home()/'hermes-agent-source/pyproject.toml'; print('\n'.join(tomllib.loads(p.read_text())['tool']['uv']['override-dependencies']))" > ~/hermes-overrides.txt

    uv pip compile pyproject.toml \
      ~/hermes-agent-source/pyproject.toml \
      --override ~/hermes-overrides.txt \
      --python-version 3.14 \
      -o ~/omnishop-hermes-requirements.txt

    uv pip sync ~/omnishop-hermes-requirements.txt

    uv pip install --no-deps -e ~/hermes-agent-source

    uv pip install pytest

## 4. Configure Hermes

    export HERMES_HOME="$HOME/.omnishop-hermes"

    mkdir -p "$HERMES_HOME"
    chmod 700 "$HERMES_HOME"

Create config.yaml inside HERMES_HOME:

    tools:
      tool_search:
        enabled: "off"

Configure OPENROUTER_API_KEY securely using
the deployment environment.

Do not commit API keys or environment secrets.

Ensure that the backend directory is included
in PYTHONPATH when required.

## 5. Verify Runtime

    python -c "import main; from integrations.ai_agent.service import ask_agent; from run_agent import AIAgent; print('Runtime ready')"

## 6. Run Tests

    python -m pytest integrations/ai_agent/tests -q

For database integration tests, configure a
separate empty PostgreSQL test database named
omnishop_agent_test and build its tables with
`DATABASE_URL=<that database> uv run alembic upgrade head`.

Set DATABASE_URL to the isolated test database
before running the integration suite.

## Production Considerations

This setup is a verified development approach,
not a finalized production deployment.

The backend maintainer must approve the combined
Python version and dependency configuration,
provider selection, data privacy requirements,
timeouts, authentication wiring and deployment
strategy before merging.


## Known Upstream Dependency Override

Hermes Agent v1.0.4 explicitly overrides Pillow to
version 13.0.0, while browser-harness 0.1.13 declares
an exact dependency on Pillow 12.3.0.

This upstream override is documented in Hermes'
pyproject.toml for security-related reasons.

As a result, uv pip check reports one known
dependency incompatibility.

Browser tools are not part of the authorized
OmniShop business toolsets.

The tested environment passed all 93 automated
tests and the FastAPI same-process smoke test.

The dependency override must be reviewed during
production deployment.

Optional store policy environment variables: OMNISHOP_CURRENCY (verified
three-letter currency code) and OMNISHOP_DELIVERY_DAYS (0–365, verified delivery
SLA). Unset values mean no currency claim and no invented delivery date.
OMNISHOP_MODEL may select a tested fixed model; the default remains
openrouter/free. Tables such as ai_conversation_resets come from
the Alembic migrations (`uv run alembic upgrade head`). Never deploy the patch before reviewing current
frontend/channel integrations and testing with an isolated database.
