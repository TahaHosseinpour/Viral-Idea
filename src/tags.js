// Keyword groups — each group is collected and z-scored independently so
// low-volume topics (e.g. Qdrant) rank against themselves, not against OpenAI.
//
// ⚠ HN Algolia uses AND for multi-word queries.
//   Keep each entry as ONE word or a short phrase where both words co-occur naturally
//   (e.g. "prompt engineering" is fine; "RAG retrieval" is too restrictive).
//
// "all" is virtual — the server merges all real groups at request time.

export const TAGS = [
  { id: "all", label: "All", isVirtual: true },

  {
    id: "models",
    label: "AI Models",
    hn: {
      queries: [
        "GPT-5", "GPT-4o", "Gemini", "Llama", "DeepSeek", "Mistral", "Qwen",
        "Grok", "o3", "Claude", "Anthropic", "OpenAI", "DeepMind", "xAI",
      ],
      minPoints: 10,
    },
    red: {
      queries: [
        "GPT-5", "GPT-4o", "Gemini", "Llama", "DeepSeek", "Mistral",
        "Claude", "Anthropic", "OpenAI", "xAI Grok",
      ],
    },
  },

  {
    id: "agent-frameworks",
    label: "Agent Frameworks",
    hn: {
      queries: [
        "LangChain", "LangGraph", "CrewAI", "AutoGen", "LlamaIndex",
        "Pydantic AI", "Smolagents", "Mastra", "Agno",
        "OpenAI Agents", "Claude Agents", "Google ADK", "Semantic Kernel",
      ],
      minPoints: 5,
    },
    red: {
      queries: [
        "LangChain", "LangGraph", "CrewAI", "AutoGen", "LlamaIndex",
        "AI agent framework", "Claude Agents",
      ],
    },
  },

  {
    id: "protocols",
    label: "Protocols",
    hn: {
      queries: [
        "MCP", "Model Context Protocol", "A2A", "tool calling", "function calling",
      ],
      minPoints: 5,
    },
    red: {
      queries: [
        "Model Context Protocol", "MCP Claude", "A2A agents", "tool calling",
      ],
    },
  },

  {
    id: "concepts",
    label: "Concepts",
    hn: {
      // Single words / naturally co-occurring pairs only — avoid AND traps
      queries: [
        "RAG", "fine-tuning", "embeddings", "vector database",
        "prompt engineering", "context window", "multimodal",
        "reasoning model", "HITL", "knowledge graph", "inference",
      ],
      minPoints: 5,
    },
    red: {
      queries: [
        "RAG", "fine-tuning LLM", "embeddings AI", "prompt engineering",
        "multimodal AI", "context window",
      ],
    },
  },

  {
    id: "automation",
    label: "Automation",
    hn: {
      queries: [
        "n8n", "Dify", "Flowise", "Langflow", "Make automation",
        "AI automation", "workflow automation", "no-code AI", "Zapier AI",
      ],
      minPoints: 5,
    },
    red: {
      queries: [
        "n8n", "Dify", "Flowise", "Langflow", "AI automation",
        "workflow automation",
      ],
    },
  },

  {
    id: "devtools",
    label: "Dev Tools",
    hn: {
      queries: [
        "Cursor", "Claude Code", "Copilot", "Windsurf", "v0",
        "Bolt", "Replit Agent", "Firecrawl", "Ollama", "vLLM",
        "LangSmith", "Langfuse", "E2B",
      ],
      minPoints: 5,
    },
    red: {
      queries: [
        "Cursor editor", "Claude Code", "GitHub Copilot", "Ollama",
        "vLLM", "AI coding",
      ],
    },
  },

  {
    id: "infrastructure",
    label: "Infrastructure",
    hn: {
      queries: [
        "Qdrant", "Pinecone", "Weaviate", "Chroma", "pgvector",
        "Hugging Face", "AI infrastructure",
      ],
      minPoints: 5,
    },
    red: {
      queries: [
        "Qdrant", "Pinecone", "Weaviate", "Hugging Face", "pgvector",
        "vector database",
      ],
    },
  },
];

export const REAL_TAGS = TAGS.filter((t) => !t.isVirtual);

export function getTag(id) {
  return TAGS.find((t) => t.id === id);
}
