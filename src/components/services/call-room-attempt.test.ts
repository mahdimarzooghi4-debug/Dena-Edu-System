import { describe, expect, it, vi } from "vitest";
import { CallRoomAttempt } from "./call-room-attempt";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

describe("call room attempt lifetime", () => {
  it("aborts pending token work and cannot start a room after cancellation", async () => {
    const dispose = vi.fn();
    const attempt = new CallRoomAttempt(dispose);
    const token = deferred<string>();
    const pending = attempt.step(() => token.promise);
    attempt.cancel();
    token.resolve("late token");
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    const createRoom = vi.fn(async () => "room");
    await expect(attempt.step(createRoom)).rejects.toMatchObject({ name: "AbortError" });
    expect(createRoom).not.toHaveBeenCalled();
    expect(attempt.signal.aborted).toBe(true);
    expect(dispose).not.toHaveBeenCalled();
  });

  it.each(["connect", "microphone", "camera"])("disposes the same room again after a late %s completion", async () => {
    const dispose = vi.fn();
    const room = { id: "old" };
    const attempt = new CallRoomAttempt(dispose);
    attempt.setRoom(room);
    const work = deferred<void>();
    const pending = attempt.step(() => work.promise);
    attempt.cancel();
    attempt.cancel();
    expect(dispose).toHaveBeenCalledExactlyOnceWith(room);
    work.resolve();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(dispose.mock.calls).toEqual([[room], [room]]);
  });

  it("cleans up after a rejected stale media operation without affecting a new attempt", async () => {
    const dispose = vi.fn();
    const old = new CallRoomAttempt(dispose);
    const fresh = new CallRoomAttempt(dispose);
    const oldRoom = { id: "old" }, newRoom = { id: "new" };
    old.setRoom(oldRoom);
    fresh.setRoom(newRoom);
    const media = deferred<void>();
    const pending = old.step(() => media.promise);
    old.cancel();
    media.reject(new Error("device denied"));
    await expect(pending).rejects.toThrow("device denied");
    expect(dispose.mock.calls).toEqual([[oldRoom], [oldRoom]]);
    expect(fresh.active).toBe(true);
    expect(fresh.room).toBe(newRoom);
    await expect(fresh.step(async () => "ready")).resolves.toBe("ready");
  });

  it("disposes a room assigned after cancellation immediately", () => {
    const dispose = vi.fn();
    const attempt = new CallRoomAttempt(dispose);
    attempt.cancel();
    const room = { id: "late" };
    attempt.setRoom(room);
    expect(dispose).toHaveBeenCalledExactlyOnceWith(room);
  });
});
