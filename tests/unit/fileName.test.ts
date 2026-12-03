import { describe, expect, it } from "vitest";
import { resumeFileName } from "../../src/fileName";

describe("resumeFileName", () => {
  it("uses the first name, the last initial and the job title", () => {
    expect(resumeFileName("Matvey Dubrovsky", "Backend Developer", "pdf")).toBe(
      "Matvey_D_Backend_Developer.pdf",
    );
  });

  it("ends in the chosen format", () => {
    expect(resumeFileName("Matvey Dubrovsky", "Backend Developer", "docx")).toBe(
      "Matvey_D_Backend_Developer.docx",
    );
  });

  it("turns punctuation and extra spaces into single underscores", () => {
    expect(
      resumeFileName("  Matvey   Dubrovsky ", "Sr. Backend Developer (Remote) / EMEA!", "pdf"),
    ).toBe("Matvey_D_Sr_Backend_Developer_Remote_EMEA.pdf");
    expect(resumeFileName("Mary Jane Watson", "Dev", "pdf")).toBe("Mary_W_Dev.pdf");
  });

  it("handles a one-word name and an empty name or title", () => {
    expect(resumeFileName("Matvey", "Backend Developer", "pdf")).toBe(
      "Matvey_Backend_Developer.pdf",
    );
    expect(resumeFileName("", "Backend Developer", "pdf")).toBe("Resume_Backend_Developer.pdf");
    expect(resumeFileName("Matvey Dubrovsky", "", "pdf")).toBe("Matvey_D.pdf");
  });

  it("keeps letters outside Latin-1 and drops symbols", () => {
    expect(
      resumeFileName(
        "\u0410\u043b\u0435\u043a\u0441 \u0418\u0432\u0430\u043d\u043e\u0432",
        "Dev 2",
        "pdf",
      ),
    ).toBe("\u0410\u043b\u0435\u043a\u0441_\u0418_Dev_2.pdf");
    expect(
      resumeFileName("Jos\u00e9 N\u00fa\u00f1ez", "D\u00e9veloppeur \u2192 Backend", "pdf"),
    ).toBe("Jos\u00e9_N_D\u00e9veloppeur_Backend.pdf");
  });
});
