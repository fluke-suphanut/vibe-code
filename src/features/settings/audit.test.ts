import { describe, expect, it } from "vitest";
import { auditSubject, diffFields } from "./audit";

describe("settings audit history", () => {
  it("lists only the fields that changed, with Thai labels", () => {
    const before = { id: "x", code: "BR-ARI", name_th: "สาขาอารีย์", is_active: true, created_at: "t" };
    const after = { id: "x", code: "BR-ARI", name_th: "สาขาอารีย์ใหม่", is_active: false, created_at: "t" };
    expect(diffFields(before, after)).toEqual([
      { field: "name_th", label: "ชื่อ", before: "สาขาอารีย์", after: "สาขาอารีย์ใหม่" },
      { field: "is_active", label: "ใช้งาน", before: "ใช่", after: "ไม่ใช่" },
    ]);
  });

  it("shows roles in Thai and an emptied site list as a dash", () => {
    const changes = diffFields(
      { roles: ["branch_staff"], sites: ["BR-SIAM"], all_sites: false },
      { roles: ["branch_manager", "branch_staff"], sites: [], all_sites: true },
    );
    expect(changes.map((c) => [c.label, c.before, c.after])).toEqual([
      ["ทุก site", "ไม่ใช่", "ใช่"],
      ["บทบาท", "พนักงานสาขา", "ผู้จัดการสาขา, พนักงานสาขา"],
      ["site ที่เข้าถึง", "BR-SIAM", "—"],
    ]);
  });

  it("a create lists the new values and names the record", () => {
    const after = { code: "BR-RAMA9", type: "branch", name_th: "สาขาพระราม 9", is_active: true };
    expect(diffFields(null, after).map((c) => c.after)).toEqual(["BR-RAMA9", "สาขา", "สาขาพระราม 9", "ใช่"]);
    expect(auditSubject(null, after, "id")).toBe("สาขาพระราม 9 (BR-RAMA9)");
    expect(auditSubject({ name_th: "ก", email: "a@b" }, null, "id")).toBe("ก (a@b)");
  });
});
