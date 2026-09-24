import { describe, expect, it } from "vitest";
import { groupedNav, navFor, type NavItem } from "./nav";

describe("nav", () => {
  it("branch managers do not see purchasing or settings", () => {
    const hrefs = navFor(["branch_manager"]).map((i) => i.href);
    expect(hrefs).toContain("/stock");
    expect(hrefs).not.toContain("/purchase-orders");
    expect(hrefs).not.toContain("/settings");
  });

  it("groups entries in section order and keeps NAV order inside a group", () => {
    const groups = groupedNav(navFor(["admin"]));
    expect(groups.map((g) => g.group)).toEqual(["ภาพรวม", "คลังสินค้า", "จัดซื้อ", "ครัวและ POS", "ระบบ"]);
    expect(groups.find((g) => g.group === "คลังสินค้า")!.items.map((i) => i.href)).toEqual([
      "/stock",
      "/items",
      "/transfers",
      "/waste",
    ]);
  });

  it("puts entries without a group under ระบบ", () => {
    const loose: NavItem = { href: "/new-thing", label: "ใหม่" };
    const groups = groupedNav([loose]);
    expect(groups).toEqual([{ group: "ระบบ", items: [loose] }]);
  });
});
