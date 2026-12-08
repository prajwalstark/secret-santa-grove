import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { supabase } from "@/integrations/supabase/client";
import { Reveal } from "@/routes/reveal.$token";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));
const rpc = vi.mocked(supabase.rpc);
const row = { participant_name: "Ana", recipient_name: "Ben", exchange_name: "Winter", budget: "$25", exchange_date: "2026-12-24", note: "A handmade gift" };
function open(token = "test-token") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Reveal token={token} /></QueryClientProvider>);
}
beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.clearAllMocks();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("participant privacy", () => {
  it("reads only get_my_match with the given token, never a table", async () => {
    rpc.mockResolvedValue({ data: [row], error: null } as never);
    open("private-link-code");
    await screen.findByRole("button", { name: "Show my match" });
    expect(rpc).toHaveBeenCalledWith("get_my_match", { _token: "private-link-code" });
    expect(supabase.from).not.toHaveBeenCalled();
  });
  it("keeps the recipient out of the page until shown and removes it when hidden", async () => {
    rpc.mockResolvedValue({ data: [row], error: null } as never);
    open();
    const show = await screen.findByRole("button", { name: "Show my match" });
    expect(screen.queryByText("Ben")).not.toBeInTheDocument();
    fireEvent.click(show);
    expect(screen.getByText("Ben")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide it" }));
    expect(screen.queryByText("Ben")).not.toBeInTheDocument();
  });
  it("offers no reveal action for an unknown token", async () => {
    rpc.mockResolvedValue({ data: [], error: null } as never);
    open();
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Show my match" })).not.toBeInTheDocument();
  });
  it("offers no reveal action before a draw", async () => {
    rpc.mockResolvedValue({ data: [{ ...row, recipient_name: null }], error: null } as never);
    open();
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    expect(screen.queryByText("Ben")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show my match" })).not.toBeInTheDocument();
  });
});
