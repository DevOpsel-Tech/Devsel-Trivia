import { beforeEach, describe, expect, it, vi } from "vitest";
import { generarCodigoUnico } from "../../src/services/game.mutations.js";
import { prisma } from "../../src/lib/prisma.js";

vi.mock("../../src/lib/prisma.js", () => ({
  prisma: { game: { findUnique: vi.fn() } },
}));

describe("códigos de sala", () => {
  beforeEach(() => vi.resetAllMocks());

  it("mantiene el formato y comprueba la unicidad, incluso tras una colisión", async () => {
    vi.mocked(prisma.game.findUnique)
      .mockResolvedValueOnce({} as never)
      .mockResolvedValueOnce(null);

    const code = await generarCodigoUnico();

    expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    expect(prisma.game.findUnique).toHaveBeenCalledTimes(2);
    expect(prisma.game.findUnique).toHaveBeenLastCalledWith({ where: { code } });
  });
});
