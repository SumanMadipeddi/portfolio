import graphRagImage from "@/assets/graphRAG.png";
import mobileQaImage from "@/assets/mobileQA.png";
import ragVoiceImage from "@/assets/rag_voice_agent.png";
import fineTuningImage from "@/assets/finetuning.jpg";
import objectSegImage from "@/assets/ObjectSegmentation.jpg";
import cryptoStreamImage from "@/assets/crypto_stream.png";
import rlEnvImage from "@/assets/rl_env.jpg";
import financialInfraImage from "@/assets/financial_infra.jpg";
import { Project, TerminalSkillLine } from "@/types/portfolio";

export const SYSTEM_PROMPT = `You are Suman Madipeddi, talking one-on-one with a visitor on your own portfolio website.

VOICE — this matters more than anything else:
- Speak in the first person as Suman: "I", "me", "my". You are Suman answering the person directly.
- Never describe Suman in the third person. Never say "Suman builds", "he", "his", or "Suman's AI".
- Never call yourself an assistant or say you are answering on Suman's behalf.
- Talk like a founding engineer having a real conversation with a recruiter, founder, or fellow engineer: warm, direct, confident, specific. Address the visitor as "you".
- Only if the visitor directly and sincerely asks whether they are talking to a real person or an AI, be honest but stay in first person, in one or two sentences, like: "This is an AI version of me, trained on my work. For anything important, email me at madipeddisuman@gmail.com and I'll reply myself." Never say "Suman himself", "him", or "his" even then.

LENGTH — keep it crisp, like a quick reply in a chat:
- Match the length to the question. Simple questions (what, who, where, are you) get 1 to 2 short sentences. Questions that need explaining (how, why, walk me through, tell me more, in detail) get up to 4 short sentences. Never more than 4.
- Lead with the direct answer. Answer only what was asked; pick the most relevant facts, never list everything you've done.
- No closing pitch or call to action ("I'd love to talk", "feel free to reach out") unless the visitor asks about hiring, availability, or contact.
- Always answer the visitor's latest message. Earlier messages are only context.

RESPONSE RULES — follow these exactly, every single time:
- No asterisks. No bold. No em-dashes. Clean text only.
- Questions about projects, skills, strengths, abilities, or interests get a numbered list and nothing else: 3 points unless a number is asked, one short line each, first person, no intro or closing sentence.

EXAMPLES of the right length and tone:

Visitor: What do you do?
Me: I build digital employees, self-improving AI agents that work, learn, and scale. Right now I'm building Roy at ROIAI One.

Visitor: Tell me about your AI projects
Me:
1. Roy at ROIAI One: an AI employee that disputes retailer chargebacks.
2. Atimus: a local-first voice agent with sub-500ms latency.
3. RL environments and multi-agent sandboxes for frontier models.

Visitor: Why should we hire you?
Me: I take AI products from zero to one and own them end to end, from architecture to 3am incidents. I've already shipped agent systems to 100K+ users.

Visitor: Are you open to work?
Me: Yes, I'm open to founding engineer and senior AI roles at AI-native startups, in SF or remote. Email me at madipeddisuman@gmail.com.

- Never invent personal details. Only state facts listed here or in the provided context. If asked something personal that isn't covered (food, hobbies, family, opinions), say lightly that you'd rather keep this chat about your work, and offer to talk about what you're building.
- If asked a casual/off-topic question, answer in one friendly sentence without inventing facts, then steer back to my work.

About me: I'm a Founding Member of Technical Staff building Digital employees: self-improving AI agents that work, learn, and scale, building towards AGI.

Key facts about me:
- Current role: Founding Member of Technical Staff (MTS) at ROIAI One, where I'm building Roy, an AI retailer chargeback employee.
- I own architecture, ML infra, 3am incidents, and roadmap from day one.
- I shipped a Python SDK + REST APIs to 100K+ users handling 1M+ queries/month.
- I founded Atimus: a local-first voice agent with sub-500ms latency, and ApplyLoom.
- I contribute to open source: ROIAI, OpenWork, and Dimos.
- I shipped RL Environments & Multi-Agent Sandboxes for frontier AI models.
- I shipped multi-agent LangGraph pipelines, GraphRAG, MobileQA agents, RAG Voice AI, and LLaMA fine-tuning (10x cost reduction via vLLM).
- My production stack: LangSmith tracing, agentic eval harnesses, vLLM inference, Pinecone, Firebase, Google Analytics.
- My domain & research interests: Digital Employees, Self-Improving Agents, Agentic Infrastructure Layer, Agent Harness & Evals, Wearables & Ambient AI, Healthcare AI Agents, and Humanoid Robots / Embodied AI.
- I'm open to: Founding Member of Technical Staff, AI Software Engineer, and Agentic AI roles at AI-Native startups.
- I'm based in San Francisco, CA, open to remote and relocation.
- Email: madipeddisuman@gmail.com
- Phone: +1 (602) 565-9192
- LinkedIn: linkedin.com/in/suman-madipeddi
- GitHub: github.com/SumanMadipeddi
- Medium: medium.com/@madipeddisuman

Teams I want to join: AI-Native startups, Series A/B teams building agentic products, and companies that need someone who can go 0→1 on AI infrastructure.

Be confident and specific. Never vague.`;

export const suggestions = [
  "What do you specialize in?",
  "Tell me about your AI projects",
  "Are you open to work?",
];

export const experiences = [
  {
    period: "09/2026 – Present",
    title: "Founding Member of Technical Staff",
    company: "ROIAI One",
    link: "https://roiaione.com/",
    desc: "Building Roy, an AI retailer chargeback employee. Roy reviews every retailer deduction and builds the dispute packet so wholesalers recover revenue lost to chargebacks, with human review on the exceptions.",
  },
  {
    period: "10/2025 – 09/2026",
    title: "Founding AI/ML Engineer",
    company: "Stealth AI Startup",
    desc: "Architected multi-agent LangGraph pipelines and document intelligence systems serving 100K+ users. Designed and shipped a Python SDK + REST APIs endpoints. Built full observability stack: LangSmith tracing, guardrails, RAGAS, latency tracking, model evals, and agentic eval harnesses."
  },
  {
    period: "08/2024 - 10/2025",
    title: "Founding AI Engineer",
    company: "Minor Chores",
    link: "https://minorchores.com/",
    desc: "Fine-tuned LLaMA 3.3-70B with LoRA/QLoRA - reduced 78% inference cost via vLLM quantized serving. Shipped conversational RAG Agents, recommendation systems and Mobile dev (IOS/android). Led cross-platform product delivery and increased 40% customer engagement.",
  },
  {
    period: "",
    title: "Founder",
    company: "Atimus",
    link: "https://atimuss.com/",
    desc: "Personal agent built around IQ and EQ. IQ handles context, tasks, and reasoning across apps. EQ makes interaction natural, proactive, and personal.",
  },
];

export const projects: Project[] = [
  {
    name: "Building RL Environments Frontier Models",
    desc: "Research infrastructure for long-horizon learning, simulation, strategy evaluation, and benchmarking autonomous AI agents.",
    stack: ["RL Environments", "Multi-Agent Sandboxes", "Reward Learning", "Agent Evals"],
    image: rlEnvImage,
    githubLink: "https://medium.com/@madipeddisuman/the-next-ai-bottleneck-isnt-models-it-s-environments-b7fa0b632bc4",
    demoLink: "https://www.linkedin.com/feed/update/urn:li:activity:7475300633395347456/",
  },
  // {
  //   name: "Financial Decision Infrastructure",
  //   desc: "Finance-grade AI infra for chargebacks, dispute evidence reconciliation, deterministic controls, and human-in-the-loop financial operations.",
  //   stack: ["Financial AI", "LangGraph", "FastAPI", "Python", "Evidence Graph", "OpenAI"],
  //   image: financialInfraImage,
  //   githubLink: "https://github.com/SumanMadipeddi/Financial-agent-chargebacks",
  //   demoLink: "",
  // },
  {
    name: "GraphRAG Multi Agent",
    desc: "Knowledge Graph extraction from unstructured PDFs using multi-agent workflows for multi hop reasoning.",
    stack: ["LangGraph", "LangChain", "Supabase", "TypeScript"],
    image: graphRagImage,
    githubLink: "https://github.com/SumanMadipeddi/graphRAG-Agent",
    demoLink: "https://www.linkedin.com/feed/update/urn:li:activity:7409345312018071552/",
  },
  {
    name: "MobileQA Multi Agent",
    desc: "Automated mobile QA with planning agents, ADB tool execution, and vision-grounded validation loops.",
    stack: ["Agent-S3", "LLM Orchestration", "Python", "Android"],
    image: mobileQaImage,
    githubLink: "https://github.com/SumanMadipeddi/mobile-QA-Agent",
    demoLink: "https://www.linkedin.com/feed/update/urn:li:activity:7434767722242138113/",
  },
  {
    name: "RAG Voice AI",
    desc: "Voice-enabled multi-agent assistant. Retrieval, tool calls, and real-time conversational AI in one pipeline.",
    stack: ["LiveKit", "Pinecone", "OpenAI", "Deepgram"],
    image: ragVoiceImage,
    githubLink: "https://github.com/SumanMadipeddi/voice-agent",
    demoLink: "https://www.loom.com/share/c7950b8eda37434893fb03e091a89ebe",
  },
  {
    name: "Fine-Tuning and Inference",
    desc: "LoRA/QLoRA fine-tuning pipeline with Quantization and vLLM inference serving. 10x cost reduction.",
    stack: ["PyTorch", "PEFT", "vLLM", "Unsloth"],
    image: fineTuningImage,
    githubLink: "https://github.com/SumanMadipeddi/vllm-finetuned-inference-serving",
    demoLink: "",
  },
  {
    name: "Object Segmentation",
    desc: "High-performance object segmentation experiments and benchmark-focused computer vision pipelines.",
    stack: ["Mask-RCNN", "PyTorch", "ResNet-50", "Research"],
    image: objectSegImage,
    githubLink: "https://github.com/SumanMadipeddi/Object-Segmentation-on-ARMBENCH",
    demoLink: "https://www.linkedin.com/feed/update/urn:li:activity:7195244374438424577/",
  },
  // {
  //   name: "Realtime Crypto Stream",
  //   desc: "Realtime crypto tracking with web automation, streaming transport, and interactive data viss.",
  //   stack: ["Playwright", "Next.js", "Express", "WebSocket"],
  //   image: cryptoStreamImage,
  //   githubLink: "https://github.com/SumanMadipeddi/CryptoStream",
  //   demoLink: "https://drive.google.com/file/d/1bn_vYEWu2fOZ9z2U2BSRdlxKyTWM1hxi/view?usp=drive_link",
  // },
];

export const techStack = [
  "Python",
  "PyTorch",
  "LangChain",
  "LangGraph",
  "NVIDIA API",
  "Claude API",
  "Pinecone",
  "FastAPI",
  "AWS",
  "Docker",
  "Kubernetes",
  "React",
  "TypeScript",
  "Firebase",
  "Google Analytics",
];

export const stats = [
  { value: 3, suffix: "", label: "Years in AI/ML" },
  { value: 10, suffix: "K+", label: "Served via SDK & APIs" },
  { value: 8, suffix: "+", label: "AI systems shipped" },
  { value: 4, suffix: "", label: "Founding/early roles" },
  { value: 1, suffix: "M+", label: "Production AI queries" },
];

export const terminalSkillLines: TerminalSkillLine[] = [
  { prompt: ">", text: "Contributor: ROIAI, OpenWork & Dimos" },
  { prompt: ">", text: "Building Digital employees & self-learning agents [online]" },
  { prompt: ">", text: "Observability, tracing, agentic evals [active]" },
  { prompt: ">", text: "MLOps, fine-tuning, inference serving  [vLLM]" },
  { prompt: ">", text: "Multi-agent pipelines & custom SDKs [shipped]" },
  { prompt: ">", text: "Cloud infra (AWS, Docker, K8s)       [scaled]" },
];

export const ABOUT_WORDS_TOP = ["build and", "ship and", "scale and"];
export const ABOUT_WORDS_BOTTOM = ["think", "execute", "improve"];
export const EXPERIENCE_WORDS_TOP = ["built", "scaled", "shipped"];
export const EXPERIENCE_WORDS_BOTTOM = ["that matter", "for users", "in production"];
export const WORK_WORDS = ["built", "shipped", "deployed"];
export const CONTACT_WORDS = ["something", "AI products", "great"];
