import { beforeAll, describe, expect, it } from "vitest";
import { UnauthorizedException } from "@nestjs/common";
import jwt from "jsonwebtoken";
import { JwtService } from "./jwt.service.js";

beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5434/test";
  process.env.REDIS_URL = "redis://127.0.0.1:6379";
  process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";
  process.env.VISION_SERVICE_URL = "http://127.0.0.1:8001";
});

describe("JwtService", () => {
  const service = new JwtService();

  it("round-trips guest claims WITHOUT a registered flag", () => {
    const claims = service.verify(service.sign({ userId: "u1" }));
    expect(claims.userId).toBe("u1");
    expect(claims.registered).toBeUndefined();
  });

  it("round-trips the registered flag for phone/WeChat sessions", () => {
    const claims = service.verify(service.sign({ userId: "u1", registered: true }));
    expect(claims.registered).toBe(true);
  });

  it("a forged registered:'yes' string never becomes a registered session", () => {
    // Craft a token with a non-boolean registered claim using the same secret.
    const forged = jwt.sign({ userId: "u1", registered: "yes" }, process.env.JWT_SECRET!);
    const claims = service.verify(forged);
    expect(claims.registered).toBeUndefined();
  });

  it("rejects tokens signed with a different secret", () => {
    const foreign = jwt.sign({ userId: "u1" }, "another-secret-another-secret-32ch");
    expect(() => service.verify(foreign)).toThrow(UnauthorizedException);
  });

  it("rejects expired tokens", () => {
    const expired = jwt.sign({ userId: "u1" }, process.env.JWT_SECRET!, { expiresIn: -10 });
    expect(() => service.verify(expired)).toThrow(UnauthorizedException);
  });

  it("rejects structurally-malformed payloads (no userId)", () => {
    const malformed = jwt.sign({ something: "else" }, process.env.JWT_SECRET!);
    expect(() => service.verify(malformed)).toThrow(UnauthorizedException);
  });
});
