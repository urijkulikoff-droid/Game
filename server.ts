import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy-loaded GoogleGenAI client
let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is not set. Please add it in the Secrets panel in AI Studio.");
    }
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

// API endpoint for consulting the Senior Unity Developer
app.post("/api/consult", async (req, res) => {
  try {
    const { message, chatHistory } = req.body;
    if (!message) {
       res.status(400).json({ error: "Message is required." });
       return;
    }

    const ai = getAiClient();
    
    const systemPrompt = `You are an elite, senior-level Unity & C# Game Developer acting as the lead architect for the multiplatform game "Tanks 2.5D: Прорыв" (Tanks 2.5D: Breakthrough). 
Your tone is professional, pragmatic, highly knowledgeable, and helpful. You are a true C# and Unity expert.
Respond in Russian language (matching the user's request language) and keep answers technically pristine, structured, and focused on implementing game mechanics in Unity.
Do not use flowery marketing language or say things like 'as an AI'. Speak as the lead developer. Show code snippets in C# where appropriate.
Context of the project:
- Base: Remake of 8-bit Battle City gameplay.
- View: Isometric 45-degree Orthographic 2.5D camera (like Diablo).
- Target platforms: PC (WASD/Keyboard) and Mobile (Android/iOS, virtual joysticks).
- Tech stack: Unity Engine, C#, Universal Render Pipeline (URP).
You are discussing technical architectural questions about PlayerTankController, IsometricCameraController, Projectile, destructible walls, URP particles, performance optimization, mobile input, or physics.`;

    const contents = [
      { role: "user", parts: [{ text: systemPrompt }] },
    ];

    if (chatHistory && Array.isArray(chatHistory)) {
      chatHistory.forEach((item: any) => {
         contents.push({
           role: item.role === "user" ? "user" : "model",
           parts: [{ text: item.text }]
         });
      });
    }

    contents.push({
      role: "user",
      parts: [{ text: message }]
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: contents,
    });

    res.json({ reply: response.text });
  } catch (error: any) {
    console.error("Gemini API error:", error);
    res.status(500).json({ 
      error: error.message || "Something went wrong. Make sure your GEMINI_API_KEY is configured in AI Studio Secrets." 
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
