import { GoogleGenAI, Type } from "@google/genai";

let ai: GoogleGenAI | null = null;

try {
  if (process.env.API_KEY) {
    ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }
} catch (error) {
  console.error("Failed to initialize Gemini Client", error);
}

export const fetchCreativePhrases = async (count: number = 10): Promise<string[]> => {
  if (!ai) return [];

  try {
    const model = "gemini-2.5-flash"; 
    const prompt = `Generate ${count} short, warm, creative, and poetic phrases about the universe, connection, love, and stardust. They should be inspiring and feel magical. Maximum 8 words per phrase. Return a JSON array of strings.`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });

    if (response.text) {
      const parsed = JSON.parse(response.text);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
    return [];
  } catch (error) {
    console.warn("Gemini API Error:", error);
    return [];
  }
};