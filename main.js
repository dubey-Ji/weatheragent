require("dotenv").config();
const { tavily } = require("@tavily/core");
const { GoogleGenerativeAI } = require("@google/generative-ai");

// Setup the client
const genAi = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const client = tavily({ apiKey: process.env.TAVILY_API_KEY });

// Tools
function getWeather({ location }) {
  if (!location) return "Please provide a location";

  const mockDB = {
    tokyo: "Sunny, 25°C",
    "new york": "Cloudy, 14°C",
    london: "Rainy, 9°C",
    paris: "Rainy 11°C",
  };
  const key = location.toLowerCase();
  return mockDB[key] || "Weather data not available.";
}

async function webSearch({ query }) {
  if (!query) return "Please provide a query";

  const response = await client.search(query, { include_answer: "basic" });
  console.log("response of websearch", response.answer);
  return response.answer;
}

// Tools registery
const toolsRegistery = {
  getWeather,
  webSearch,
};

// The tool menu
const toolsDefinition = [
  {
    functionDeclarations: [
      {
        name: "getWeather",
        description: "Get current weather for user given location",
        parameters: {
          type: "object",
          properties: {
            location: {
              type: "string",
              description: "The city or state, e.g. San Francisco, CA",
            },
          },
          required: ["location"],
        },
      },
      {
        name: "webSearch",
        description:
          "Use it for web search to get latest data that is beyond your train model date.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "User search query",
            },
          },
          required: ["query"],
        },
      },
    ],
  },
];

const model = genAi.getGenerativeModel({
  model: "gemini-2.5-flash",
  systemInstruction: `
You are a helpful assistant with access to tools.
RULE 1: If a user asks for real-time information (weather, stocks, news), you MUST use the "webSearch" tool first to confirm the entity.
RULE 2: Do NOT assume you know the location, stock ticker, or current leader. Verify it.
RULE 3: You must prioritize tool outputs over your internal knowledge. If tool data conflicts with your memory, use the tool data.
`,
  tools: toolsDefinition,
});

async function run() {
  // 1. Start the Chat Session
  const chat = model.startChat();

  // 2. Send the User's Message
  //   const userMessage = "What is the weather in the capital of France?";
  //   const userMessage = "How much is 50 USD in Euros?";
  const userMessage = "What is the current price of Apple stock in Euros?";
  console.log(`User: ${userMessage}`);
  const result = await chat.sendMessage(userMessage);
  let response = result.response;

  console.log(response.functionCalls());
  while (response.functionCalls() !== undefined) {
    // 3. Check what the AI wanted to do
    const functionCalls = response.functionCalls();

    console.log("AI Response (Tool Call):", functionCalls);

    for (let i = 0; i < functionCalls.length; i++) {
      const toolName = functionCalls[i].name;
      const toolArgs = functionCalls[i].args;

      const toolFn = toolsRegistery[toolName];

      const toolResponse = await toolFn(toolArgs);

      //   console.log("response", response);

      const responsePart = {
        functionResponse: {
          name: toolName,
          response: {
            name: toolName,
            content: { toolResponse }, // Sending the result as an object
          },
        },
      };
      // We pass an array because there could be multiple tool responses
      const result = await chat.sendMessage([responsePart]);

      response = result.response;

      //   console.log("finalResult", finalResult.response.functionCalls());
    }
    // console.log("Final Agent Response:", finalResult.response.text());
  }
  console.log("Final Agent Response:", response.text());
}

run();
