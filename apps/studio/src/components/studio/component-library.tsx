"use client";

import * as React from "react";
import { LayoutTemplate, MessageSquare, Plus, Search, X } from "lucide-react";
import type { Spec } from "@json-render/core";
import {
  EMAIL_COMPONENT_CATALOG_META,
  EMAIL_COMPONENT_CATEGORIES,
  STARTER_EMAIL_SPECS,
  type CatalogComponentMeta,
  type EmailComponentCategory,
  type StarterTemplatePreset,
} from "@mailshot/email-components/client";
import { Button, InfoTooltip, Input, Tooltip } from "@/components/ui";
import { cn } from "@/lib/utils";

export const PRESET_SHORT_LABELS: Record<string, string> = {
  "welcome-onboarding": "Welcome",
  "weekly-newsletter": "Weekly newsletter",
  "product-launch-bento": "Product launch bento",
  "visual-gallery-showcase": "Visual gallery",
  "founder-editorial-note": "Founder note",
  "transactional-receipt": "Transactional receipt",
};

export function getPresetDisplayName(preset: { id: string; name: string }): string {
  return PRESET_SHORT_LABELS[preset.id] ?? preset.name;
}

const CATEGORY_PILL_LABELS: Partial<Record<EmailComponentCategory, string>> = {
  headers: "Headers",
  heroes: "Heroes & Backgrounds",
  editorial: "Editorial & Text",
  media: "Media, Galleries & Bento",
  newsletter: "Content & Newsletters",
  conversion: "Conversion & Transactional",
  footers: "Footers & Compliance",
  layout: "Layout & Surfaces",
  standard: "Standard Primitives",
};

const FOOTER_TYPES = new Set([
  "ComplianceFooter",
  "FooterMultiColumn",
  "FooterSocial",
  "FooterMinimal",
  "FooterNewsletter",
]);

const DEFAULT_BODY_STYLE = {
  backgroundColor: "#f5f5f4",
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  padding: "28px 16px",
  margin: "0",
};

const DEFAULT_CONTAINER_STYLE = {
  backgroundColor: "#ffffff",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  maxWidth: "600px",
  margin: "0 auto",
  padding: "28px 32px",
};

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function toCamelKey(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

function createUniqueKey(base: string, elements: Record<string, unknown>): string {
  if (!(base in elements)) return base;
  let idx = 2;
  while (`${base}${idx}` in elements) {
    idx += 1;
  }
  return `${base}${idx}`;
}

function createBaseSpec(): Spec {
  return {
    root: "html",
    elements: {
      html: { type: "Html", props: { lang: "en" }, children: ["head", "preview", "body"] },
      head: { type: "Head", props: {}, children: [] },
      preview: { type: "Preview", props: { text: "Email preview" }, children: [] },
      body: { type: "Body", props: { style: DEFAULT_BODY_STYLE }, children: ["container"] },
      container: { type: "Container", props: { style: DEFAULT_CONTAINER_STYLE }, children: [] },
    },
  };
}

function getStandardPrimitiveProps(name: string): Record<string, unknown> {
  switch (name) {
    case "Container":
      return { style: { maxWidth: "600px", margin: "0 auto", padding: "16px 0" } };
    case "Section":
      return { style: { padding: "16px 0" } };
    case "Row":
      return { style: { width: "100%", padding: "8px 0" } };
    case "Column":
      return { style: { padding: "0 8px", verticalAlign: "top" } };
    case "Heading":
      return {
        as: "h2",
        text: "Section heading",
        style: {
          fontSize: "20px",
          fontWeight: "600",
          lineHeight: "1.3",
          color: "#18181b",
          margin: "16px 0 8px",
        },
      };
    case "Text":
      return {
        text: "Write your message here. Use {{ firstName }} to personalize for each subscriber.",
        style: {
          fontSize: "15px",
          lineHeight: "1.6",
          color: "#3f3f46",
          margin: "0 0 12px",
        },
      };
    case "Link":
      return {
        text: "Read the documentation",
        href: "https://mailshot.dev/docs",
        style: { color: "#2563eb", textDecoration: "underline", fontSize: "15px" },
      };
    case "Button":
      return {
        text: "Get started",
        href: "https://mailshot.dev",
        style: {
          backgroundColor: "#18181b",
          color: "#ffffff",
          padding: "10px 18px",
          borderRadius: "8px",
          fontSize: "14px",
          fontWeight: "500",
          textDecoration: "none",
          display: "inline-block",
        },
      };
    case "Image":
      return {
        src: "https://images.unsplash.com/photo-1557683316-973673baf926?w=1000&q=80",
        alt: "Email feature image",
        width: "536",
        style: { width: "100%", borderRadius: "8px", display: "block" },
      };
    case "Hr":
      return { style: { borderColor: "#e4e4e7", margin: "20px 0" } };
    default:
      return {};
  }
}

/**
 * Inserts a valid block for any catalog component (using `exampleProps` or safe primitive defaults)
 * into the active JSON email spec and returns the updated immutable Spec.
 */
export function insertComponentIntoSpec(
  currentSpec: Spec | null,
  component: CatalogComponentMeta,
): Spec {
  const baseSpec: Spec =
    currentSpec && currentSpec.root && currentSpec.elements
      ? cloneValue(currentSpec)
      : createBaseSpec();

  const elements = baseSpec.elements as Record<
    string,
    { type: string; props: Record<string, unknown>; children?: string[] }
  >;

  // Locate target container element
  let targetKey: string | undefined;
  if (elements.container) {
    targetKey = "container";
  } else {
    targetKey =
      Object.keys(elements).find((k) => elements[k]?.type === "Container") ??
      (elements.body ? "body" : Object.keys(elements).find((k) => elements[k]?.type === "Body")) ??
      baseSpec.root;
  }

  const targetElement = elements[targetKey];
  if (!targetElement) {
    return baseSpec;
  }

  const newKey = createUniqueKey(toCamelKey(component.name), elements);
  const props = component.exampleProps
    ? cloneValue(component.exampleProps)
    : getStandardPrimitiveProps(component.name);

  const childKeys: string[] = [];

  // Provide meaningful default children for container/wrapper blocks so insertion renders immediately
  if (
    component.name === "SectionWrapper" ||
    component.name === "Section" ||
    component.name === "Container" ||
    component.name === "Column"
  ) {
    const innerTextKey = createUniqueKey(`${newKey}Text`, elements);
    elements[innerTextKey] = {
      type: "Text",
      props: {
        text: "Edit this section content in the JSON spec or ask the AI designer to customize it.",
        style: { fontSize: "14px", lineHeight: "1.6", color: "#3f3f46", margin: "0" },
      },
      children: [],
    };
    childKeys.push(innerTextKey);
  } else if (component.name === "Row") {
    const col1Key = createUniqueKey(`${newKey}ColLeft`, elements);
    const col2Key = createUniqueKey(`${newKey}ColRight`, elements);
    const text1Key = createUniqueKey(`${newKey}TextLeft`, elements);
    const text2Key = createUniqueKey(`${newKey}TextRight`, elements);

    elements[text1Key] = {
      type: "Text",
      props: {
        text: "Left column content",
        style: { fontSize: "14px", lineHeight: "1.5", color: "#3f3f46", margin: "0" },
      },
      children: [],
    };
    elements[text2Key] = {
      type: "Text",
      props: {
        text: "Right column content",
        style: { fontSize: "14px", lineHeight: "1.5", color: "#3f3f46", margin: "0" },
      },
      children: [],
    };
    elements[col1Key] = {
      type: "Column",
      props: { style: { width: "50%", paddingRight: "8px", verticalAlign: "top" } },
      children: [text1Key],
    };
    elements[col2Key] = {
      type: "Column",
      props: { style: { width: "50%", paddingLeft: "8px", verticalAlign: "top" } },
      children: [text2Key],
    };
    childKeys.push(col1Key, col2Key);
  }

  elements[newKey] = {
    type: component.name,
    props,
    children: childKeys,
  };

  const existingChildren = Array.isArray(targetElement.children) ? [...targetElement.children] : [];

  if (component.category === "headers") {
    if (
      component.name !== "AnnouncementBar" &&
      existingChildren.length > 0 &&
      elements[existingChildren[0]!]?.type === "AnnouncementBar"
    ) {
      existingChildren.splice(1, 0, newKey);
    } else {
      existingChildren.unshift(newKey);
    }
  } else if (component.category === "footers") {
    existingChildren.push(newKey);
  } else {
    // Insert right before trailing footer blocks if present
    let insertAt = existingChildren.length;
    while (insertAt > 0) {
      const prevKey = existingChildren[insertAt - 1];
      const prevEl = prevKey ? elements[prevKey] : undefined;
      if (prevEl && FOOTER_TYPES.has(prevEl.type)) {
        insertAt -= 1;
      } else {
        break;
      }
    }
    existingChildren.splice(insertAt, 0, newKey);
  }

  targetElement.children = existingChildren;

  return {
    ...baseSpec,
    elements,
  };
}

export interface ComponentLibraryProps {
  activeTemplateKey?: string;
  onInsertComponent: (component: CatalogComponentMeta) => void;
  onInsertComponentViaAi?: (component: CatalogComponentMeta) => void;
  onSelectPreset: (presetId: string) => void;
}

export function ComponentLibrary({
  activeTemplateKey,
  onInsertComponent,
  onInsertComponentViaAi,
  onSelectPreset,
}: ComponentLibraryProps) {
  const [query, setQuery] = React.useState("");
  const [activeCategory, setActiveCategory] = React.useState<"all" | EmailComponentCategory>("all");

  const categoryCounts = React.useMemo(() => {
    const counts = new Map<EmailComponentCategory, number>();
    for (const item of EMAIL_COMPONENT_CATALOG_META) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredComponents = React.useMemo(() => {
    return EMAIL_COMPONENT_CATALOG_META.filter((item) => {
      if (activeCategory !== "all" && item.category !== activeCategory) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.description.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeCategory, normalizedQuery]);

  const groupedSections = React.useMemo(() => {
    if (activeCategory !== "all" || normalizedQuery.length > 0) {
      return null;
    }
    return EMAIL_COMPONENT_CATEGORIES.map((category) => ({
      category,
      label: CATEGORY_PILL_LABELS[category.id] ?? category.label,
      items: EMAIL_COMPONENT_CATALOG_META.filter((item) => item.category === category.id),
    })).filter((group) => group.items.length > 0);
  }, [activeCategory, normalizedQuery]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {/* Sticky header controls: Presets + Search + Category filter strip */}
      <div className="flex min-w-0 flex-col gap-3 bg-surface-page px-4 py-3 hairline-b">
        {/* Starter email presets quick-switcher */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <LayoutTemplate
              className="size-3.5 shrink-0 text-content-tertiary"
              aria-hidden="true"
            />
            <span className="text-xs font-medium text-content-secondary">Starter presets</span>
            <InfoTooltip
              content="Switch the active template to any of the six pre-built React Email layouts in one click."
              label="About starter presets"
              side="right"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {STARTER_EMAIL_SPECS.map((preset: StarterTemplatePreset) => {
              const isCurrent = activeTemplateKey === `broadcasts/${preset.id}`;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  className={cn(
                    "inline-flex h-7 shrink-0 cursor-pointer items-center rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    isCurrent
                      ? "bg-primary text-primary-foreground"
                      : "bg-surface-sunken/70 text-content-secondary hover:bg-surface-hover/80 hover:text-content-primary",
                  )}
                >
                  {getPresetDisplayName(preset)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search + Component count */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[200px] flex-1">
            <Input
              variant="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${EMAIL_COMPONENT_CATALOG_META.length} components…`}
              aria-label="Search email components"
              leadingIcon={<Search className="size-3.5" />}
              trailingAction={
                query ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setQuery("")}
                    className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-content-tertiary hover:bg-surface-hover hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                ) : undefined
              }
            />
          </div>
          <div className="flex shrink-0 items-center gap-1 text-xs text-content-tertiary tabular-nums">
            <span>
              {filteredComponents.length} of {EMAIL_COMPONENT_CATALOG_META.length}
            </span>
            <InfoTooltip
              content="Click Insert to add a valid block directly to the email spec and re-render the live preview."
              label="About inserting components"
              side="left"
            />
          </div>
        </div>

        {/* Horizontal scrollable category filter pills */}
        <div
          role="tablist"
          aria-label="Filter components by category"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === "all"}
            onClick={() => setActiveCategory("all")}
            className={cn(
              "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              activeCategory === "all"
                ? "bg-primary text-primary-foreground"
                : "bg-surface-sunken/70 text-content-secondary hover:bg-surface-hover/80 hover:text-content-primary",
            )}
          >
            <span>All</span>
            <span
              className={cn(
                "tabular-nums",
                activeCategory === "all" ? "text-primary-foreground/75" : "text-content-tertiary",
              )}
            >
              {EMAIL_COMPONENT_CATALOG_META.length}
            </span>
          </button>

          {EMAIL_COMPONENT_CATEGORIES.map((category) => {
            const count = categoryCounts.get(category.id) ?? 0;
            const isActive = activeCategory === category.id;
            const pillLabel = CATEGORY_PILL_LABELS[category.id] ?? category.label;
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(category.id)}
                className={cn(
                  "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "bg-surface-sunken/70 text-content-secondary hover:bg-surface-hover/80 hover:text-content-primary",
                )}
              >
                <span>{pillLabel}</span>
                <span
                  className={cn(
                    "tabular-nums",
                    isActive ? "text-primary-foreground/75" : "text-content-tertiary",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable catalog grid */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {filteredComponents.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-surface-sunken/70 px-6 py-10 text-center">
            <p className="text-sm font-medium text-content-primary">No matching components</p>
            <p className="text-xs text-content-tertiary">
              Try a different keyword or reset the active category filter.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery("");
                setActiveCategory("all");
              }}
            >
              Reset filters
            </Button>
          </div>
        ) : groupedSections ? (
          <div className="flex flex-col gap-6">
            {groupedSections.map(({ category, label, items }) => (
              <section key={category.id} className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 pb-1.5 hairline-b">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-medium text-content-primary">{label}</h3>
                    <InfoTooltip
                      content={category.description}
                      label={`About ${label}`}
                      side="right"
                    />
                  </div>
                  <span className="text-xs text-content-tertiary tabular-nums">{items.length}</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {items.map((item) => (
                    <ComponentTile
                      key={item.name}
                      item={item}
                      onInsert={onInsertComponent}
                      onInsertViaAi={onInsertComponentViaAi}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {filteredComponents.map((item) => (
              <ComponentTile
                key={item.name}
                item={item}
                onInsert={onInsertComponent}
                onInsertViaAi={onInsertComponentViaAi}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ComponentTile({
  item,
  onInsert,
  onInsertViaAi,
}: {
  item: CatalogComponentMeta;
  onInsert: (component: CatalogComponentMeta) => void;
  onInsertViaAi?: (component: CatalogComponentMeta) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-3 rounded-xl bg-surface-sunken/70 p-3.5 transition-colors hover:bg-surface-hover/60">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-sm font-medium text-content-primary">{item.title}</p>
          <span className="shrink-0 text-[0.6875rem] text-content-tertiary">{item.name}</span>
        </div>
        <p className="line-clamp-2 text-xs leading-relaxed text-pretty text-content-secondary">
          {item.description}
        </p>
      </div>

      <div className="flex items-center justify-end gap-1.5">
        {onInsertViaAi && (
          <Tooltip content="Ask AI to place and customize this block" side="top">
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label={`Ask AI to insert ${item.title}`}
              onClick={() => onInsertViaAi(item)}
            >
              <MessageSquare className="size-3.5 shrink-0" aria-hidden="true" />
            </Button>
          </Tooltip>
        )}
        <Button
          variant="secondary"
          size="sm"
          iconSide="left"
          onClick={() => onInsert(item)}
          className="bg-surface-raised shadow-raised hover:bg-surface-hover"
        >
          <Plus className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Insert</span>
        </Button>
      </div>
    </div>
  );
}
