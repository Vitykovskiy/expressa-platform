import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import OrderCard from "./OrderCard.vue";

describe("OrderCard", () => {
  it.each(["CREATED", "ACCEPTED", "PREPARING", "ISSUED"] as const)(
    "does not render a duplicate status cue for %s",
    (stage) => {
      const wrapper = mountCard(stage);

      expect(wrapper.find(".order-card__pickup-cue").exists()).toBe(false);
    },
  );

  it("shows the unique pickup cue for READY before the expanded composition", async () => {
    const wrapper = mountCard("READY");

    expect(wrapper.get(".order-card__pickup-cue").text()).toBe(
      "Заберите заказ на кассе.",
    );
    await wrapper.get(".order-card__header").trigger("click");
    expect(
      wrapper
        .find(".order-card__pickup-cue")
        .element.compareDocumentPosition(
          wrapper.get(".order-card__details").element,
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps disclosure semantics without a visible duplicate caption", async () => {
    const wrapper = mountCard("CREATED");
    const header = wrapper.get(".order-card__header");

    expect(wrapper.text()).not.toContain("Показать состав");
    expect(header.attributes("aria-expanded")).toBe("false");
    expect(header.attributes("aria-label")).toContain("Показать состав");

    await header.trigger("click");

    expect(header.attributes("aria-expanded")).toBe("true");
    expect(header.attributes("aria-label")).toContain("Скрыть состав");
    expect(
      wrapper.find(`#${header.attributes("aria-controls")}`).exists(),
    ).toBe(true);
  });
});

function mountCard(
  stage: "CREATED" | "ACCEPTED" | "PREPARING" | "READY" | "ISSUED",
) {
  return mount(OrderCard, {
    props: {
      order: {
        createdAt: "2026-09-10T12:00:00.000Z",
        id: "00000000-0000-4000-8000-000000000001",
        items: [],
        number: "20260910-001",
        stage,
        pickupSlot: null,
        rejection: null,
        total: 320,
      },
      stageLabel: "Статус",
    },
    global: { stubs: { UiBtn: { template: "<button><slot /></button>" } } },
  });
}
