import { describe, expect, it } from "vitest";
import { htmlStringToText, htmlToText, probeOf } from "../../src/sites/text";

function element(html: string): Element {
  const div = document.createElement("div");
  div.innerHTML = html;
  return div;
}

describe("htmlToText", () => {
  it("keeps paragraph breaks and bullets", () => {
    const text = htmlToText(
      element("<p>One.</p><p>Two.</p><ul><li>a</li><li>b</li></ul><p>End.</p>"),
    );
    expect(text).toBe("One.\n\nTwo.\n\n- a\n- b\n\nEnd.");
  });

  it("keeps blocks inside a list item on the bullet line", () => {
    const text = htmlToText(
      element("<ul><li><p>a</p></li><li><div>b</div><p>c</p></li></ul><p>End.</p>"),
    );
    expect(text).toBe("- a\n- b c\n\nEnd.");
  });

  it("turns br into a line break and collapses spaces", () => {
    expect(htmlToText(element("Hello   <br>world&nbsp;again"))).toBe("Hello\nworld again");
  });

  it("drops scripts and styles", () => {
    expect(htmlToText(element("<style>p{}</style><p>Text</p><script>x()</script>"))).toBe("Text");
  });
});

describe("htmlStringToText", () => {
  it("reads raw and doubly escaped html", () => {
    expect(htmlStringToText("<p>Raw</p>", document)).toBe("Raw");
    expect(htmlStringToText("&lt;p&gt;Escaped&lt;/p&gt;", document)).toBe("Escaped");
  });
});

describe("probeOf", () => {
  it("counts the elements a selector finds and how much text they hold, never the text", () => {
    const root = element("<p class='a'>Hello</p><p class='a'> World </p><p class='b'></p>");
    expect(probeOf(root, ".a")).toEqual({ name: ".a", found: 2, chars: 10 });
    expect(probeOf(root, ".missing")).toEqual({ name: ".missing", found: 0, chars: 0 });
  });
});
