import { describe, expect, it } from "vitest";
import {
  applicationRows,
  branch,
  initial,
  validate,
} from "../../../../supabase/functions/imaging-registration/model";

function fixture() {
  const a = initial("owner@example.com");
  Object.assign(a, {
    name: "Crescent",
    number: "RC-123",
    contact: "Ada",
    phone: "+234 803 456 7890",
    authorized: true,
    consent: true,
  });
  a.branches = [
    {
      ...branch(),
      name: "Main",
      phone: a.phone,
      street: "Market Road",
      city: "Ikeja",
      state: "Lagos",
    },
  ];
  a.modalities = ["MRI"];
  a.services = [{ name: "MRI Brain", category: "MRI", price: "20000", duration: "30" }];
  return a;
}
describe("imaging registration", () => {
  it("maps separate clinic applications without exposing evidence as photos", () => {
    const a = fixture();
    a.branches.push({ ...a.branches[0], name: "Second", hours: branch().hours });
    a.branches[1].hours[0].isOpen = false;
    a.identity = "owner/private.pdf";
    expect([0, 1, 2, 3].map((i) => validate(a, i))).toEqual(["", "", "", ""]);
    const rows = applicationRows(a, "owner", "group");
    expect(rows).toHaveLength(2);
    expect(rows[1].operating_hours.filter((item) => "isOpen" in item)).toHaveLength(7);
    expect(rows[1].operating_hours[7]).toMatchObject({
      imaging: { branch: "Second", identity: a.identity, group: "group", services: a.services },
    });
    expect(rows[1].operating_hours[0]).toMatchObject({ isOpen: false });
    expect(rows[0].operating_hours[0]).toMatchObject({ isOpen: true });
    expect(rows[0]).not.toHaveProperty("facility_image_urls");
  });
  it("requires contact details, hours, unique branches and consent", () => {
    const a = fixture();
    a.phone = "123";
    expect(validate(a, 0)).toBeTruthy();
    a.branches[0].hours[0].closeTime = "06:00";
    expect(validate(a, 1)).toBeTruthy();
    a.branches[0].hours = branch().hours;
    a.branches.push(a.branches[0]);
    expect(validate(a, 1)).toBeTruthy();
    a.consent = false;
    expect(validate(a, 3)).toBeTruthy();
  });
  it("rejects invalid prices, duplicate names, missing modalities and unavailable appointments", () => {
    const a = fixture();
    for (const price of ["", "0", "-2", "NaN", "1.234", "10000000000"]) {
      a.services[0].price = price;
      expect(validate(a, 2)).toBeTruthy();
    }
    a.services[0].price = "20";
    a.services.push(a.services[0]);
    expect(validate(a, 2)).toBeTruthy();
    a.services.pop();
    a.modalities.push("CT");
    expect(validate(a, 2)).toBeTruthy();
    a.modalities.pop();
    a.scheduled = false;
    expect(validate(a, 2)).toBeTruthy();
  });
});

it("requires configured evidence and rejects superseded signatures", () => {
  const a = fixture();
  const rules = {
    required: ["professional" as const],
    versions: { terms: "1", fees: "2", data: "1" },
  };
  expect(validate(a, 3, rules)).toContain("Professional");
  a.professional = "owner/licence.pdf";
  a.versions = { ...rules.versions, fees: "1" };
  expect(validate(a, 3, rules)).toContain("Fee agreement");
  a.versions.fees = "2";
  expect(validate(a, 3, rules)).toBe("");
});

it("keeps each reapplication and signer's versions independent", () => {
  const a = fixture();
  a.versions = { terms: "v1", fees: "v2", data: "v3" };
  const record = applicationRows(a, "first-user", "retry-group")[0];
  expect(record.operating_hours[7]).toMatchObject({
    imaging: { group: "retry-group", versions: { terms: "v1", fees: "v2", data: "v3" } },
  });
  expect(record.applicant_id).toBe("first-user");
  expect(record.registration_document).toBeNull();
});
