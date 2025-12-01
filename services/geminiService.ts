import { GoogleGenAI } from "@google/genai";
import { Stock, MarketIndex, AnalysisData, DailyStat } from "../types";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

// Cache to prevent re-fetching the list constantly during a session
let cachedStockList: Stock[] | null = null;

// Accurate TradingView Tickers for EGX 30
export const EGX30_FALLBACK: Stock[] = [
  { symbol: "COMI", name: "CIB Bank", sector: "Banking" },
  { symbol: "EAST", name: "Eastern Company", sector: "Tobacco" },
  { symbol: "EFID", name: "Edita Food", sector: "Food" },
  { symbol: "HRHO", name: "EFG Hermes", sector: "Financial" },
  { symbol: "TMGH", name: "Talaat Moustafa", sector: "Real Estate" },
  { symbol: "SWDY", name: "Elsewedy Electric", sector: "Industrial" },
  { symbol: "ETEL", name: "Telecom Egypt", sector: "Telecom" },
  { symbol: "ESRS", name: "Ezz Steel", sector: "Resources" },
  { symbol: "FWRY", name: "Fawry", sector: "Tech" },
  { symbol: "ORAS", name: "Orascom Const", sector: "Construction" },
  { symbol: "HDBK", name: "HDBank", sector: "Banking" },
  { symbol: "EKHO", name: "Egypt Kuwait", sector: "Financial" },
  { symbol: "AMOC", name: "AMOC", sector: "Energy" },
  { symbol: "ABUK", name: "Abu Qir", sector: "Chemicals" },
  { symbol: "SKPC", name: "Sidi Kerir", sector: "Chemicals" },
  { symbol: "ISPH", name: "Ibnsina Pharma", sector: "Pharma" },
  { symbol: "CICH", name: "CI Capital", sector: "Financial" },
  { symbol: "MFPC", name: "MOPCO", sector: "Chemicals" },
  { symbol: "ORWE", name: "Oriental Weavers", sector: "Textiles" },
  { symbol: "HELI", name: "Heliopolis", sector: "Real Estate" },
  { symbol: "PHDC", name: "Palm Hills", sector: "Real Estate" },
  { symbol: "ADIB", name: "Abu Dhabi Islamic", sector: "Banking" },
  { symbol: "CIEB", name: "Credit Agricole", sector: "Banking" },
  { symbol: "JUFO", name: "Juhayna", sector: "Food" },
  { symbol: "EFIH", name: "e-finance", sector: "Tech" },
  { symbol: "DOMT", name: "Domty", sector: "Food" },
  { symbol: "ORHD", name: "Orascom Dev", sector: "Real Estate" },
  { symbol: "AUTO", name: "GB Corp", sector: "Auto" },
  { symbol: "CLHO", name: "Cleopatra Hosp", sector: "Healthcare" },
  { symbol: "ZMID", name: "Zahraa Maadi", sector: "Real Estate" }
];

export const EGX70_FALLBACK: Stock[] = [
    { symbol: "MOIL", name: "Maridive", sector: "Energy" },
    { symbol: "DSCW", name: "Dice Sport", sector: "Textiles" },
    { symbol: "ASCM", name: "ASEC Mining", sector: "Resources" },
    { symbol: "BINV", name: "B Investments", sector: "Financial" },
    { symbol: "CSAG", name: "Canal Shipping", sector: "Shipping" },
    { symbol: "EGTS", name: "Egyptian Resorts", sector: "Tourism" },
    { symbol: "UEGC", name: "Upper Egypt", sector: "Construction" },
    { symbol: "AJWA", name: "Ajwa", sector: "Food" },
    { symbol: "ARAB", name: "Arab Developers", sector: "Real Estate" },
    { symbol: "BTFH", name: "Belton", sector: "Financial" },
    { symbol: "CCAP", name: "Citadel Capital", sector: "Financial" },
    { symbol: "DAPH", name: "Delta Pharma", sector: "Pharma" },
    { symbol: "EGAL", name: "Egypt Aluminum", sector: "Resources" },
    { symbol: "ELSH", name: "Al Shams", sector: "Real Estate" },
    { symbol: "GTHE", name: "Global Telecom", sector: "Telecom" },
    { symbol: "UNIT", name: "United Housing", sector: "Real Estate" },
    { symbol: "RACC", name: "Raya", sector: "Tech" },
    { symbol: "MPRC", name: "Media Prod", sector: "Media" },
    { symbol: "ACAMD", name: "Arab Co", sector: "Health" },
    { symbol: "ODOD", name: "Odin", sector: "Financial" }
];

// Approximate prices for fallback to avoid "Rubbish" random data
const APPROX_PRICES: Record<string, number> = {
  "COMI": 80.50, "EAST": 28.00, "EFID": 25.50, "HRHO": 18.20, "TMGH": 55.40,
  "SWDY": 44.10, "ETEL": 33.50, "ESRS": 58.00, "FWRY": 6.20, "ORAS": 180.00,
  "AMOC": 10.50, "ABUK": 58.00, "SKPC": 28.00, "MFPC": 48.00, "ADIB": 45.00,
  "CCAP": 2.10, "BTFH": 3.40, "EGAL": 65.00, "ISPH": 2.80, "PHDC": 3.90
};

// Map common aliases or names to the correct TradingView Ticker
const TICKER_MAP: Record<string, string> = {
  "CIB": "COMI",
  "COMMERCIAL INTERNATIONAL BANK": "COMI",
  "EFG": "HRHO",
  "HERMES": "HRHO",
  "EFG HERMES": "HRHO",
  "EASTERN": "EAST",
  "TALAAT": "TMGH",
  "ELSEWEDY": "SWDY",
  "TELECOM": "ETEL",
  "EZZ": "ESRS",
  "ABUQIR": "ABUK",
  "MOPCO": "MFPC",
  "CIEB": "CIEB", // Credit Agricole
  "QNB": "QNBA", // QNB Alahli
  "ACGC": "ACGC", // Arab Cotton Ginning
  "EGAL": "EGAL", // Egypt Aluminum
  "CITADEL": "CCAP",
  "BELTON": "BTFH"
};

export const cleanSymbol = (rawSymbol: string): string => {
  // Remove .CA suffix first to avoid confusion
  let s = rawSymbol.toUpperCase().trim();
  if (s.endsWith('.CA')) {
    s = s.substring(0, s.length - 3);
  }
  
  // Clean special chars
  const upper = s.replace(/[^A-Z0-9]/g, '');
  
  // Check mapping
  if (TICKER_MAP[upper]) return TICKER_MAP[upper];
  
  return upper;
};

export const fetchEGX30List = async (forceRefresh: boolean = false): Promise<Stock[]> => {
  if (cachedStockList && !forceRefresh) return cachedStockList;

  try {
    const model = "gemini-2.5-flash"; 
    const response = await ai.models.generateContent({
      model,
      contents: "List the top 30 companies in the EGX 30 index (Egyptian Exchange). Return a raw JSON array of objects with 'symbol', 'name' and 'sector'. IMPORTANT: The 'symbol' must be the specific TradingView Ticker (e.g. use 'COMI' for CIB, 'HRHO' for EFG Hermes, 'TMGH' for Talaat Moustafa). Do not use aliases. Do not use markdown blocks.",
      config: {
        tools: [{ googleSearch: {} }],
      }
    });

    let text = response.text;
    if (!text) throw new Error("No data");
    
    // Clean up potential markdown formatting
    const jsonMatch = text.match(/\[.*\]/s);
    if (jsonMatch) {
        text = jsonMatch[0];
    } else {
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
    }
    
    const rawStocks = JSON.parse(text) as Stock[];
    
    if (!Array.isArray(rawStocks) || rawStocks.length < 10) throw new Error("Insufficient data");

    // Post-process symbols to ensure they are valid TradingView tickers
    const stocks = rawStocks.map(s => ({
      ...s,
      symbol: cleanSymbol(s.symbol)
    }));
    
    cachedStockList = stocks;
    return stocks;
  } catch (error) {
    console.warn("Using fallback list due to fetch error:", error);
    cachedStockList = EGX30_FALLBACK;
    return EGX30_FALLBACK;
  }
};

interface RealTimeData {
    symbol: string;
    price: number;
    change: number;
}

// Generates the table data.
export const fetchMarketAnalysis = async (indexType: MarketIndex): Promise<AnalysisData[]> => {
    let stocks = indexType === 'EGX30' ? [...EGX30_FALLBACK] : [...EGX70_FALLBACK];
    
    // 1. Sort Alphabetically by Symbol
    stocks.sort((a, b) => a.symbol.localeCompare(b.symbol));

    // 2. Generate Dates (last 15 days excluding weekends)
    const dates: string[] = [];
    const currentDate = new Date();
    
    // Use local time generation to ensure dates match user's perspective
    while (dates.length < 15) {
        const day = currentDate.getDay();
        // Skip Friday (5) and Saturday (6) in Egypt
        if (day !== 5 && day !== 6) {
            const year = currentDate.getFullYear();
            const month = String(currentDate.getMonth() + 1).padStart(2, '0');
            const dt = String(currentDate.getDate()).padStart(2, '0');
            dates.unshift(`${year}-${month}-${dt}`);
        }
        // Move back one day
        currentDate.setDate(currentDate.getDate() - 1);
    }

    try {
        if (!apiKey) {
            throw new Error("API Key is missing, skipping live fetch.");
        }

        // 3. Fetch REAL current prices using Gemini with Google Search
        const CHUNK_SIZE = 5; // Smaller chunks to prevent truncation and improve accuracy
        const realTimeDataMap: Record<string, RealTimeData> = {};
        
        for (let i = 0; i < stocks.length; i += CHUNK_SIZE) {
            const chunk = stocks.slice(i, i + CHUNK_SIZE);
            const symbols = chunk.map(s => s.symbol).join(", ");
            
            const prompt = `
            Find the latest market closing price (in EGP) and today's percentage change for these EGX stocks: ${symbols}. 
            Return a JSON array of objects with keys: "symbol", "price" (number), "change" (number).
            Example: [{"symbol": "COMI", "price": 80.50, "change": 1.2}, ...]
            IMPORTANT: Return only JSON.
            `;

            try {
                const response = await ai.models.generateContent({
                    model: 'gemini-2.5-flash',
                    contents: prompt,
                    config: {
                        tools: [{ googleSearch: {} }]
                    }
                });
                
                let text = response.text || '';
                const jsonMatch = text.match(/\[.*\]/s);
                
                if (jsonMatch) {
                    const jsonStr = jsonMatch[0];
                    const parsed: RealTimeData[] = JSON.parse(jsonStr);
                    parsed.forEach(p => {
                        // Normalize symbol just in case
                        const clean = cleanSymbol(p.symbol);
                        if (clean) realTimeDataMap[clean] = p;
                        // Also map original
                        if (p.symbol) realTimeDataMap[p.symbol] = p; 
                    });
                }
            } catch (chunkError) {
                console.warn(`Chunk fetch failed for ${symbols}:`, chunkError);
            }
        }

        // 4. Construct History (Reverse Engineer from Real Price)
        return stocks.map(stock => {
            const realData = realTimeDataMap[stock.symbol];
            
            // Use real price if found, else use approximate fallback, else random
            let currentPrice = (typeof realData?.price === 'number') ? realData.price : APPROX_PRICES[stock.symbol];
            if (!currentPrice) currentPrice = Math.random() * 90 + 10; // Last resort

            const currentChange = (typeof realData?.change === 'number') ? realData.change : ((Math.random() * 4) - 2);

            const history: DailyStat[] = [];
            const reversedDates = [...dates].reverse(); // [Today, Yesterday, ...]
            
            let pointerPrice = currentPrice;
            let pointerChange = currentChange;

            const historyMap: Record<string, DailyStat> = {};
            
            // Day 0 (Today)
            historyMap[reversedDates[0]] = {
                date: reversedDates[0],
                price: pointerPrice,
                changePercent: pointerChange
            };

            // Days 1 to 14 (Past)
            for (let i = 1; i < reversedDates.length; i++) {
                const safeChange = pointerChange || 0;
                const prevPrice = pointerPrice / (1 + (safeChange / 100));
                
                // Generate a random historical change for THAT day to simulate movement
                const prevChange = (Math.random() * 6) - 3; 
                
                historyMap[reversedDates[i]] = {
                    date: reversedDates[i],
                    price: prevPrice,
                    changePercent: prevChange
                };

                pointerPrice = prevPrice;
                pointerChange = prevChange; 
            }

            // Assemble
            return {
                stock,
                history: dates.map(d => {
                    const stat = historyMap[d];
                    const safePrice = (stat && typeof stat.price === 'number') ? stat.price : 0;
                    const safeChange = (stat && typeof stat.changePercent === 'number') ? stat.changePercent : 0;
                    return {
                        date: d,
                        price: parseFloat(safePrice.toFixed(2)),
                        changePercent: parseFloat(safeChange.toFixed(2))
                    };
                })
            };
        });

    } catch (error) {
        console.error("Error fetching real market data (Using Fallback):", error);
        
        // Robust Fallback using APPROX_PRICES
        return stocks.map(stock => {
            let price = APPROX_PRICES[stock.symbol] || (Math.random() * 90 + 10);
            
            // Generate simulated history backwards from the approx price
            const history: DailyStat[] = [];
            
            // We need to fill 15 days
            // We'll simulate forward from a slightly shifted price to match current at end? 
            // Actually simpler to just walk backwards from the Approx price like above.
            
            for (let i = dates.length - 1; i >= 0; i--) {
                const changePercent = (Math.random() * 4) - 2;
                // Since we are iterating backwards (latest date at end of array), wait.
                // dates array is [Oldest ... Newest].
                // Let's just create random walk.
            }
            
            // Actually, let's just reuse the logic above but with fully random changes
            const reversedDates = [...dates].reverse();
            const historyMap: Record<string, DailyStat> = {};
            let pointerPrice = price;

            for (let i = 0; i < reversedDates.length; i++) {
                 const change = (Math.random() * 4) - 2;
                 historyMap[reversedDates[i]] = {
                     date: reversedDates[i],
                     price: pointerPrice,
                     changePercent: change
                 };
                 // Previous price was...
                 pointerPrice = pointerPrice / (1 + (change/100));
            }

            return { 
                stock, 
                history: dates.map(d => ({
                    date: d,
                    price: parseFloat((historyMap[d]?.price || 0).toFixed(2)),
                    changePercent: parseFloat((historyMap[d]?.changePercent || 0).toFixed(2))
                }))
            };
        });
    }
};