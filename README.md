# Splitwise MCP

![Python](https://img.shields.io/badge/Python-3.12%2B-blue)
![Protocol](https://img.shields.io/badge/Protocol-MCP-green)
![Status](https://img.shields.io/badge/Status-In%20Development-orange)

A Model Context Protocol (MCP) server that bridges the Splitwise API and AI assistants, enabling natural language interaction with personal and shared expenses.

## Overview

Splitwise MCP aims to simplify expense management by allowing AI assistants to retrieve, analyze, reconcile, and manage shared expenses through a standardized interface.

The project is designed with security, extensibility, and ease of deployment in mind.

## Planned Features

- Retrieve authenticated user information.
- Access friends, groups, and outstanding balances.
- Retrieve and filter expense history.
- Analyze spending patterns.
- Reconcile shared expenses.
- Create and update expenses with user approval.
- Support integration with ChatGPT and compatible MCP clients.
- Support local and cloud deployments.

## Architecture

```text
AI Assistant / ChatGPT
          |
     MCP Protocol
          |
  Splitwise MCP Server
          |
    Splitwise REST API
          |
    Splitwise Account
```

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Core application |
| MCP SDK | Model Context Protocol implementation |
| HTTPX | Asynchronous HTTP client |
| Pydantic | Data validation |
| python-dotenv | Environment configuration |
| Splitwise API v3.0 | Expense management |
| GitHub | Version control |

## Getting Started

### Prerequisites

- Python 3.12 or later (target version)
- Git
- Splitwise account
- Splitwise API key

### Installation

Clone the repository:

```bash
git clone https://github.com/AviMehta90/splitwise-mcp.git
cd splitwise-mcp
```

Create and activate a virtual environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### Configuration

Register an application at the [Splitwise Developer Portal](https://secure.splitwise.com/apps) and generate an API key.

Create your local environment file:

```bash
cp .env.example .env
chmod 600 .env
```

Configure the environment variable:

```dotenv
SPLITWISE_API_KEY=your_api_key
```

Never commit your `.env` file or expose your API credentials.

## Planned MCP Tools

| Tool | Description |
|---|---|
| `get_current_user` | Retrieve authenticated user information |
| `get_friends` | Retrieve friends and balances |
| `get_groups` | Retrieve expense groups |
| `get_expenses` | Retrieve paginated expense history |
| `get_expense` | Retrieve individual expense details |
| `get_balances` | Summarize outstanding balances |
| `create_expense` | Create a shared expense |
| `update_expense` | Update an existing expense |

## Project Structure

```text
splitwise-mcp/
├── server.py
├── requirements.txt
├── .env.example
├── .gitignore
└── README.md
```

## Security

- Credentials are managed through environment variables.
- Secrets are excluded from version control.
- Read-only access is prioritized during initial development.
- Write operations will require explicit user approval.
- Public deployments must use appropriate authentication.
- Sensitive information must not be exposed in application logs.

## Development Roadmap

- [x] Repository initialization
- [x] Python environment setup
- [x] Dependency installation
- [ ] Splitwise API client
- [ ] Read-only MCP tools
- [ ] Error handling and input validation
- [ ] Unit and integration tests
- [ ] ChatGPT integration
- [ ] Secure MCP tunnel
- [ ] Expense creation and updates
- [ ] Docker support
- [ ] CI/CD pipeline
- [ ] Cloud deployment

## Resources

- [Splitwise API Documentation](https://dev.splitwise.com/)
- [Model Context Protocol](https://modelcontextprotocol.io/)
- [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk)

## Disclaimer

This is an independent project and is not affiliated with, endorsed by, or officially maintained by Splitwise or OpenAI.

## Author

**Avi Mehta**

[GitHub](https://github.com/AviMehta90)
