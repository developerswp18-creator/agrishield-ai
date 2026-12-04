import { NextResponse } from "next/server";
import { handleRpc } from "@/lib/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    name: "agrishield-mcp",
    transport: "http (JSON-RPC 2.0 over POST)",
    methods: ["initialize", "ping", "tools/list", "tools/call"],
  });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.slice(0, 20).map((r) => handleRpc(r)))).filter((r) => r !== null);
    return NextResponse.json(out);
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } }, { status: 400 });
  }
  const res = await handleRpc(body as Parameters<typeof handleRpc>[0]);
  return res ? NextResponse.json(res) : new NextResponse(null, { status: 202 });
}
