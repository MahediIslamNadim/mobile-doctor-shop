import { describe, expect, it } from "vitest";
import {
  countJobsWithPhotoEvidence,
  isLocalUploadUrl,
  sanitizePhotoUrl,
} from "../photoEvidence";
import { RepairJob } from "../types";

function makeJob(id: string, photo_url: string): RepairJob {
  return {
    id,
    created_at: "2027-01-01T06:00:00.000Z",
    delivered_at: null,
    customer_name: "Test",
    customer_phone: "01711000000",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "",
    seal_code: id,
    device_color_mark: "",
    photo_url,
    status: "Pending",
    service_charge: 1500,
    parts_cost: 900,
    paid_amount: 500,
    due_amount: 1000,
    net_profit: 600,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
  };
}

describe("photoEvidence", () => {
  it("accepts safe local /api/uploads/ paths and https/http URLs", () => {
    expect(sanitizePhotoUrl("/api/uploads/phone-1700000000-ab12cd34.jpg")).toBe(
      "/api/uploads/phone-1700000000-ab12cd34.jpg"
    );
    expect(sanitizePhotoUrl("https://cdn.example.com/photo.jpg")).toBe(
      "https://cdn.example.com/photo.jpg"
    );
    expect(sanitizePhotoUrl("http://127.0.0.1:3000/test.png")).toBe(
      "http://127.0.0.1:3000/test.png"
    );
    expect(isLocalUploadUrl("/api/uploads/phone-1.jpg")).toBe(true);
    expect(isLocalUploadUrl("https://cdn.example.com/a.jpg")).toBe(false);
  });

  it("blocks javascript:, data:, traversal, and protocol-relative URLs", () => {
    expect(sanitizePhotoUrl("")).toBeNull();
    expect(sanitizePhotoUrl("   ")).toBeNull();
    expect(sanitizePhotoUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizePhotoUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizePhotoUrl("//evil.example.com/a.jpg")).toBeNull();
    expect(sanitizePhotoUrl("/api/uploads/../../etc/passwd")).toBeNull();
    expect(sanitizePhotoUrl("/api/uploads/nested/file.jpg")).toBeNull();
    expect(sanitizePhotoUrl("/api/uploads/")).toBeNull();
  });

  it("counts jobs with valid photo evidence", () => {
    const jobs = [
      makeJob("MD-1", "/api/uploads/phone-1.jpg"),
      makeJob("MD-2", ""),
      makeJob("MD-3", "javascript:alert(1)"),
      makeJob("MD-4", "https://example.com/proof.webp"),
    ];
    expect(countJobsWithPhotoEvidence(jobs)).toBe(2);
  });
});
