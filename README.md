# OmniShop

A dashboard for a small online shop: customer messages from Messenger, Instagram and WhatsApp land in one inbox, where an AI agent and human agents answer them and take cash-on-delivery orders. FastAPI backend in [backend/](backend), React frontend in [frontend/](frontend). Capstone project.

**Start here: [readme/README.md](readme/README.md).** All the documentation is in [readme/](readme):

- [Run it on your computer](readme/SETUP.md)
- [Connect Messenger, Instagram and WhatsApp](readme/META_SETUP.md)
- [Deployment](readme/DEPLOYMENT.md) · [The AI agent](readme/AI_AGENT.md)
- [TODO](readme/TODO.md) · [Code review](readme/CODE_REVIEW.md) · [Decisions](readme/DECISIONS.md)

Quick start (after the first-time setup in [SETUP.md](readme/SETUP.md#part-2-first-time-setup)):
```bash
docker compose up -d --wait
cd backend && uv run python main.py      # http://localhost:8000
cd frontend && npm run dev               # http://localhost:5173 (in another window)
```
