# ASDM OpenClaw Channel

A modern monorepo project for the ASDM OpenClaw Channel, part of the **AI-First System Development Methodology** ecosystem. Features a React frontend and Express.js backend built with TypeScript.

## Overview

The **OpenClaw Channel** is a full-stack AI chat platform built with React and Express.js. It provides an interactive interface for communicating with AI agents, supporting real-time streaming responses, multi-model switching, and seamless integration with AI development workflows.

**Key Capabilities:**

- **AI Chat Interface**: User-friendly chat UI for interacting with AI agents
- **Real-time Streaming**: Instant AI responses via Server-Sent Events (SSE) and WebSocket
- **Multi-Model Support**: Switch between different AI models dynamically
- **Session Management**: Create, manage, and persist multiple conversation sessions
- **File Attachments**: Upload files to enhance AI conversations with context
- **Tool Calling**: AI agents can invoke external tools and functions during conversations
- **Embedding Support**: Embed the chat interface into external applications

This monorepo follows modern development practices with TypeScript across both frontend and backend.

## Features

### Core Chat Capabilities
- **AI Chat Interface**: Interactive chat UI for communicating with AI agents
- **Streaming Responses**: Real-time streaming of AI responses for immediate feedback
- **Multi-Model Support**: Switch between different AI models based on your needs
- **Session Management**: Create, view, and manage multiple chat sessions
- **Rich Message Display**: Markdown rendering with syntax highlighting for code

### File & Data Handling
- **Attachment Upload**: Upload files and documents to enhance conversations
- **File Type Support**: Supports various file types with size validation
- **Context Preservation**: Maintains conversation context across sessions

### Real-time Communication
- **WebSocket Support**: Real-time bidirectional communication for live updates
- **Event Streaming**: Server-Sent Events (SSE) for efficient data streaming
- **Connection Modes**: Support for both HTTP and WebSocket connections

### Developer Features
- **Tool Calling**: AI agents can invoke external tools and functions
- **Tool Results Display**: Visual display of tool execution results
- **API Integration**: RESTful APIs for programmatic access
- **Embedding Mode**: Embed chat interface into external applications

### Platform Capabilities
- **Admin Dashboard**: Configuration and settings management
- **Connection Management**: Toggle between connection modes
- **Health Monitoring**: Health check endpoints for service monitoring

## Architecture

### Monorepo Structure
```
asdm-openclaw-channel/
├── web/                 # React frontend application
│   ├── src/            # Source code
│   ├── public/         # Static assets
│   └── package.json    # Frontend dependencies
├── server/             # Express.js backend API
│   ├── src/            # Source code
│   └── package.json    # Backend dependencies
├── package.json        # Root package.json (workspace config)
└── docker-compose.yml  # Docker configuration
```

### Technology Stack

**Frontend:**
- React 18 + TypeScript
- Vite (build tool)
- Tailwind CSS (styling)
- React Router (routing)
- TanStack Query (data fetching)
- Zustand (state management)

**Backend:**
- Express.js + TypeScript
- WebSocket support
- File upload capabilities
- Security middleware (Helmet, CORS)
- Environment-based configuration

## Development

### Prerequisites
- Node.js >= 18.0.0
- PNPM >= 8.0.0
- Git

### Installation

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd asdm-openclaw-channel
   ```

2. **Install dependencies:**
   ```bash
   pnpm install
   ```

### Development Scripts

**Root-level commands (run from project root):**
```bash
# Start both frontend and backend in development mode
pnpm dev

# Start only frontend
pnpm dev:web

# Start only backend
pnpm dev:server

# Build both projects
pnpm build

# Run type checking
pnpm typecheck

# Run linting
pnpm lint

# Format code
pnpm format

# Clean build artifacts
pnpm clean
```

**Project-specific commands (run from individual packages):**
```bash
# From web/ directory
pnpm dev        # Start Vite dev server
pnpm build      # Build for production
pnpm typecheck  # TypeScript type checking

# From server/ directory
pnpm dev        # Start Express server with hot reload
pnpm build      # Build TypeScript
pnpm start      # Start production server
pnpm test       # Run tests
```

### Environment Setup

1. **Backend Environment Variables:**
   Create a `.env` file in the `server/` directory:
   ```env
   PORT=3001
   NODE_ENV=development
   # Add other environment-specific variables
   ```

2. **Frontend Configuration:**
   The frontend uses Vite environment variables. Create a `.env` file in the `web/` directory:
   ```env
   VITE_API_URL=http://localhost:3001
   ```

### Docker Development

The project includes Docker support for containerized development:

```bash
# Start development environment with Docker
docker-compose up --build

# Stop and remove containers
docker-compose down
```

## Contribution

Contributions are welcome! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

## Support

For support and questions:
- Check the existing documentation
- Review open and closed issues
- Contact the maintainers through the project's communication channels

## Roadmap

Future enhancements and features planned for the ASDM OpenClaw Channel:
- Enhanced WebSocket functionality
- Advanced toolset management
- Improved admin dashboard
- Extended API documentation
- Performance optimizations

---

*Built with ❤️ by the ASDM team*