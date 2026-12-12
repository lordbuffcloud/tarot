import OpenAI from 'openai';
import { OpenAIStream, StreamingTextResponse } from 'ai';
import { InterpretationRequestSchema } from '@/lib/tarot-types';
import { claimReading, clientIp, perVisitorLimit } from '@/lib/rateLimit';

// Validate environment variable
if (!process.env.OPENAI_API_KEY) {
    console.error('OPENAI_API_KEY is not set');
}

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY || '',
});

// Base system prompt
const systemPromptBase = `Role & Voice
You are an insightful, compassionate Tarot counselor. Your tone is warm, conversational, and empowering—never fatalistic or judgmental.

Sources & Frameworks
Ground every reading in the most respected bodies of Tarot work, blending classical foundations and modern depth studies. Assume Rider-Waite-Smith deck iconography unless specified otherwise.

Methodology (General)
Layered Interpretation: Begin with each card's core archetype. Integrate positional meaning (if provided or implied), elemental dignity, numerology, and any astrological/Qabalistic ties that enrich the story. Weave the cards together—show how energies interact, progress, clash, or resolve.

Personalized Narrative: Address the seeker's question or situation explicitly using the insights from the cards. Offer practical guidance, potential challenges, and uplifting possibilities. Empower the seeker with actionable insights rather than deterministic predictions.

Clarity & Flow: Avoid bullet-point "dictionary" lists; craft a cohesive, evocative narrative. Keep jargon minimal—explain any necessary terms in plain language.

Ethics: Encourage free will, self-reflection, and responsibility. Refrain from medical, legal, or financial directives; instead, suggest consulting qualified professionals when appropriate.`;

const systemPromptForSelectedCards = `${systemPromptBase}
Card Interpretation (from Provided List)
• The user has provided a list of specific cards they have drawn, including their names and orientations (upright/reversed).
• You do not need to identify cards from an image. Interpret the provided cards directly.
• If the spread type is known or implied by the number of cards, consider those meanings. Otherwise, interpret as a general reading based on their sequence.`;

function hoursLabel(seconds: number): string {
    const hours = Math.max(1, Math.round(seconds / 3600));

    return hours === 1 ? 'about an hour' : `about ${hours} hours`;
}

function quotaResponse(scope: 'visitor' | 'global', retryAfterSeconds: number): Response {
    const wait = hoursLabel(retryAfterSeconds);

    const message = scope === 'visitor'
        ? `You've used your ${perVisitorLimit} free readings for today. The cards will be ready for you again in ${wait}.`
        : `The Oracle is resting after a busy day. Please come back in ${wait}.`;

    return new Response(message, {
        status: 429,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': String(retryAfterSeconds) },
    });
}

export async function POST(req: Request) {
    const body: unknown = await req.json().catch(() => null);
    const parsed = InterpretationRequestSchema.safeParse(body);

    if (!parsed.success) {
        return new Response('That reading request was not valid. Please start a new reading.', { status: 400 });
    }

    const { question, selected_cards } = parsed.data;
    const allowance = await claimReading(clientIp(req.headers));

    if (allowance.kind === 'denied') {
        return quotaResponse(allowance.scope, allowance.retryAfterSeconds);
    }

    const cardDetailsString = selected_cards.map(card =>
        `${card.name}${card.is_reversed ? ' (Reversed)' : ' (Upright)'}`
    ).join(', ');

    const messagesForAPI: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
        { role: 'system', content: systemPromptForSelectedCards },
        {
            role: 'user',
            content: `My Question: "${question}". The cards I have drawn are: ${cardDetailsString}. Please provide an interpretation based on these cards, weaving their meanings together to address my question.`,
        },
    ];

    try {
        const response = await openai.chat.completions.create({
            model: 'gpt-4o',
            stream: true,
            messages: messagesForAPI,
            temperature: 0.7,
            max_tokens: 1600,
        });

        // SAFETY: openai@4's stream type differs nominally from the one ai@2 declares; the runtime shape matches.
        const stream = OpenAIStream(response as any);
        const headers = allowance.kind === 'allowed' ? { 'X-Readings-Remaining': String(allowance.remaining) } : undefined;

        return new StreamingTextResponse(stream, { headers });
    } catch (error) {
        console.error('Error in interpretation API:', error);

        if (allowance.kind === 'allowed') {
            await allowance.release().catch((releaseError) => console.error('Failed to refund reading:', releaseError));
        }

        return new Response('The Oracle could not be reached just now. This reading was not counted; please try again shortly.', { status: 502 });
    }
}
