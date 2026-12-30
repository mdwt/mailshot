import * as React from "react";
import { Column, Heading, Img, Link, Row, Section, Text } from "@react-email/components";
import type { EmailBrandTheme } from "@mailshot/shared";
import {
  CHANGELOG_CATEGORY_STYLES,
  chunkArray,
  clampRadius,
  innerRadius,
  MONO_FONT,
} from "./helpers.js";

export interface StatsRowProps {
  heading?: string;
  stats: Array<{ label: string; value: string; delta?: string }>;
  surface?: "plain" | "tinted";
}

export function createNewsletterComponents(theme: EmailBrandTheme) {
  const StatsRow = ({ props }: { props: StatsRowProps }) => {
    const tinted = props.surface === "tinted";
    const colWidth = `${Math.floor(100 / Math.max(1, props.stats.length))}%`;

    return (
      <Section
        style={{
          backgroundColor: tinted ? "#fafaf9" : undefined,
          border: tinted ? `1px solid ${theme.borderColor}` : undefined,
          borderRadius: tinted ? `${theme.borderRadius}px` : undefined,
          borderTop: tinted ? undefined : `1px solid ${theme.borderColor}`,
          borderBottom: tinted ? undefined : `1px solid ${theme.borderColor}`,
          padding: tinted ? "18px 20px" : "18px 0",
          marginTop: "20px",
          marginBottom: "20px",
        }}
      >
        {props.heading ? (
          <Text
            style={{
              margin: "0 0 12px 0",
              fontSize: "11px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: theme.mutedTextColor,
            }}
          >
            {props.heading}
          </Text>
        ) : null}
        <Row>
          {props.stats.map((stat, idx) => (
            <Column
              key={`${stat.label}-${idx}`}
              style={{
                width: colWidth,
                paddingLeft: idx > 0 ? "14px" : "0",
                paddingRight: idx < props.stats.length - 1 ? "14px" : "0",
                borderLeft: idx > 0 ? `1px solid ${theme.borderColor}` : undefined,
                verticalAlign: "top",
              }}
            >
              <Text style={{ margin: "0 0 4px 0", fontSize: "12px", color: theme.mutedTextColor }}>
                {stat.label}
              </Text>
              <Text
                style={{
                  margin: 0,
                  fontSize: "23px",
                  lineHeight: "28px",
                  fontWeight: 700,
                  letterSpacing: "-0.025em",
                  fontVariantNumeric: "tabular-nums",
                  color: theme.textColor,
                }}
              >
                {stat.value}
              </Text>
              {stat.delta ? (
                <Text
                  style={{
                    margin: "3px 0 0 0",
                    fontSize: "12px",
                    fontWeight: 500,
                    color: theme.accentColor,
                  }}
                >
                  {stat.delta}
                </Text>
              ) : null}
            </Column>
          ))}
        </Row>
      </Section>
    );
  };

  return {
    ArticleCard: ({
      props,
    }: {
      props: {
        thumbnailUrl?: string;
        thumbnailAlt?: string;
        category?: string;
        title: string;
        excerpt: string;
        readTime?: string;
        href: string;
        ctaLabel?: string;
      };
    }) => (
      <Section
        style={{
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${theme.borderRadius}px`,
          backgroundColor: theme.surfaceColor,
          padding: "18px",
          marginTop: "18px",
          marginBottom: "18px",
        }}
      >
        {props.thumbnailUrl ? (
          <Link href={props.href} style={{ display: "block", textDecoration: "none" }}>
            <Img
              src={props.thumbnailUrl}
              alt={props.thumbnailAlt ?? props.title}
              width="500"
              style={{
                display: "block",
                width: "100%",
                height: "auto",
                borderRadius: `${innerRadius(theme.borderRadius)}px`,
                marginBottom: "14px",
              }}
            />
          </Link>
        ) : null}
        {props.category || props.readTime ? (
          <Row style={{ marginBottom: "6px" }}>
            <Column>
              {props.category ? (
                <Text
                  style={{
                    margin: 0,
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    color: theme.accentColor,
                  }}
                >
                  {props.category}
                </Text>
              ) : null}
            </Column>
            {props.readTime ? (
              <Column align="right">
                <Text
                  style={{
                    margin: 0,
                    fontSize: "12px",
                    color: theme.mutedTextColor,
                    textAlign: "right",
                  }}
                >
                  {props.readTime}
                </Text>
              </Column>
            ) : null}
          </Row>
        ) : null}
        <Heading
          as="h3"
          style={{
            margin: "0 0 8px 0",
            fontSize: "18px",
            lineHeight: "25px",
            fontWeight: 700,
            letterSpacing: "-0.015em",
            color: theme.textColor,
          }}
        >
          <Link href={props.href} style={{ color: theme.textColor, textDecoration: "none" }}>
            {props.title}
          </Link>
        </Heading>
        <Text
          style={{
            margin: "0 0 12px 0",
            fontSize: "14px",
            lineHeight: "22px",
            color: theme.mutedTextColor,
          }}
        >
          {props.excerpt}
        </Text>
        <Text style={{ margin: 0, fontSize: "13px" }}>
          <Link
            href={props.href}
            style={{
              color: theme.accentColor,
              fontWeight: 600,
              textDecoration: "underline",
            }}
          >
            {props.ctaLabel ?? "Read article"} →
          </Link>
        </Text>
      </Section>
    ),

    ArticleList: ({
      props,
    }: {
      props: {
        heading?: string;
        items: Array<{
          category?: string;
          title: string;
          summary?: string;
          source?: string;
          href: string;
        }>;
      };
    }) => (
      <Section style={{ marginTop: "20px", marginBottom: "20px" }}>
        {props.heading ? (
          <Heading
            as="h2"
            style={{
              margin: "0 0 12px 0",
              fontSize: "15px",
              lineHeight: "22px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: theme.textColor,
              paddingBottom: "8px",
              borderBottom: `2px solid ${theme.textColor}`,
            }}
          >
            {props.heading}
          </Heading>
        ) : null}
        {props.items.map((item, idx) => (
          <Section
            key={`${item.title}-${idx}`}
            style={{
              paddingTop: idx > 0 ? "13px" : "6px",
              paddingBottom: idx < props.items.length - 1 ? "13px" : "0",
              borderTop: idx > 0 ? `1px solid ${theme.borderColor}` : undefined,
            }}
          >
            {item.category || item.source ? (
              <Text
                style={{
                  margin: "0 0 3px 0",
                  fontSize: "11px",
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  color: theme.mutedTextColor,
                }}
              >
                {item.category ?? ""}
                {item.category && item.source ? " — " : ""}
                {item.source ?? ""}
              </Text>
            ) : null}
            <Text
              style={{
                margin: item.summary ? "0 0 4px 0" : "0",
                fontSize: "15px",
                lineHeight: "22px",
                fontWeight: 600,
              }}
            >
              <Link
                href={item.href}
                style={{ color: theme.textColor, textDecoration: "underline" }}
              >
                {item.title}
              </Link>
            </Text>
            {item.summary ? (
              <Text
                style={{
                  margin: 0,
                  fontSize: "13px",
                  lineHeight: "20px",
                  color: theme.mutedTextColor,
                }}
              >
                {item.summary}
              </Text>
            ) : null}
          </Section>
        ))}
      </Section>
    ),

    FeatureGrid: ({
      props,
    }: {
      props: {
        heading?: string;
        columns?: "1" | "2" | "3";
        items: Array<{
          badge?: string;
          title: string;
          description: string;
          linkLabel?: string;
          linkHref?: string;
        }>;
      };
    }) => {
      const cols = props.columns === "3" ? 3 : props.columns === "2" ? 2 : 1;
      const rows = chunkArray(props.items, cols);
      const colWidth = cols === 3 ? "33.33%" : cols === 2 ? "50%" : "100%";

      return (
        <Section style={{ marginTop: "20px", marginBottom: "20px" }}>
          {props.heading ? (
            <Heading
              as="h2"
              style={{
                margin: "0 0 14px 0",
                fontSize: "17px",
                lineHeight: "24px",
                fontWeight: 700,
                color: theme.textColor,
              }}
            >
              {props.heading}
            </Heading>
          ) : null}
          {rows.map((rowItems, rowIdx) => (
            <Row key={rowIdx} style={{ marginBottom: rowIdx < rows.length - 1 ? "12px" : "0" }}>
              {rowItems.map((item, colIdx) => (
                <Column
                  key={`${item.title}-${colIdx}`}
                  style={{
                    width: colWidth,
                    verticalAlign: "top",
                    paddingRight: cols > 1 && colIdx < cols - 1 ? "6px" : "0",
                    paddingLeft: cols > 1 && colIdx > 0 ? "6px" : "0",
                  }}
                >
                  <Section
                    style={{
                      border: `1px solid ${theme.borderColor}`,
                      borderRadius: `${theme.borderRadius}px`,
                      padding: "14px 16px",
                      backgroundColor: theme.surfaceColor,
                    }}
                  >
                    {item.badge ? (
                      <Text
                        style={{
                          margin: "0 0 6px 0",
                          fontSize: "10px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.08em",
                          color: theme.accentColor,
                        }}
                      >
                        {item.badge}
                      </Text>
                    ) : null}
                    <Text
                      style={{
                        margin: "0 0 4px 0",
                        fontSize: "14px",
                        fontWeight: 600,
                        color: theme.textColor,
                      }}
                    >
                      {item.title}
                    </Text>
                    <Text
                      style={{
                        margin: 0,
                        fontSize: "13px",
                        lineHeight: "20px",
                        color: theme.mutedTextColor,
                      }}
                    >
                      {item.description}
                    </Text>
                    {item.linkLabel && item.linkHref ? (
                      <Text style={{ margin: "8px 0 0 0", fontSize: "13px" }}>
                        <Link
                          href={item.linkHref}
                          style={{
                            color: theme.accentColor,
                            fontWeight: 500,
                            textDecoration: "underline",
                          }}
                        >
                          {item.linkLabel} →
                        </Link>
                      </Text>
                    ) : null}
                  </Section>
                </Column>
              ))}
            </Row>
          ))}
        </Section>
      );
    },

    StatsRow,
    // Backward-compatible alias
    StatsStrip: StatsRow,

    TimelineSteps: ({
      props,
    }: {
      props: {
        heading?: string;
        steps: Array<{
          step?: string;
          title: string;
          description: string;
        }>;
      };
    }) => (
      <Section style={{ marginTop: "20px", marginBottom: "20px" }}>
        {props.heading ? (
          <Heading
            as="h2"
            style={{
              margin: "0 0 16px 0",
              fontSize: "17px",
              lineHeight: "24px",
              fontWeight: 700,
              color: theme.textColor,
            }}
          >
            {props.heading}
          </Heading>
        ) : null}
        {props.steps.map((item, idx) => (
          <Row
            key={`${item.title}-${idx}`}
            style={{ marginBottom: idx < props.steps.length - 1 ? "16px" : "0" }}
          >
            <Column style={{ width: "36px", verticalAlign: "top", paddingTop: "1px" }}>
              <Text
                style={{
                  margin: 0,
                  width: "26px",
                  height: "26px",
                  lineHeight: "26px",
                  textAlign: "center",
                  fontSize: "12px",
                  fontWeight: 700,
                  borderRadius: "999px",
                  backgroundColor: theme.accentColor,
                  color: theme.accentTextColor,
                }}
              >
                {item.step ?? String(idx + 1)}
              </Text>
            </Column>
            <Column
              style={{
                verticalAlign: "top",
                paddingBottom: idx < props.steps.length - 1 ? "14px" : "0",
                borderBottom:
                  idx < props.steps.length - 1 ? `1px solid ${theme.borderColor}` : undefined,
              }}
            >
              <Text
                style={{
                  margin: "0 0 3px 0",
                  fontSize: "14px",
                  fontWeight: 600,
                  color: theme.textColor,
                }}
              >
                {item.title}
              </Text>
              <Text
                style={{
                  margin: 0,
                  fontSize: "13px",
                  lineHeight: "20px",
                  color: theme.mutedTextColor,
                }}
              >
                {item.description}
              </Text>
            </Column>
          </Row>
        ))}
      </Section>
    ),

    ChangelogEntry: ({
      props,
    }: {
      props: {
        version?: string;
        releaseDate?: string;
        category?: "New" | "Improved" | "Fixed";
        headline: string;
        summary: string;
        imageUrl?: string;
        imageAlt?: string;
        linkLabel?: string;
        linkHref?: string;
      };
    }) => {
      const cat = props.category ?? "New";
      const catStyle = CHANGELOG_CATEGORY_STYLES[cat];

      return (
        <Section
          style={{
            border: `1px solid ${theme.borderColor}`,
            borderRadius: `${clampRadius(theme.borderRadius, 12)}px`,
            padding: "18px 20px",
            marginTop: "18px",
            marginBottom: "18px",
            backgroundColor: theme.surfaceColor,
          }}
        >
          <Row style={{ marginBottom: "10px" }}>
            <Column style={{ verticalAlign: "middle" }}>
              <Text style={{ margin: 0, fontSize: "11px", lineHeight: "18px" }}>
                <span
                  style={{
                    display: "inline-block",
                    backgroundColor: catStyle.bg,
                    color: catStyle.color,
                    border: `1px solid ${catStyle.border}`,
                    borderRadius: "999px",
                    fontWeight: 700,
                    padding: "2px 9px",
                    marginRight: "8px",
                  }}
                >
                  {cat}
                </span>
                {props.version ? (
                  <span
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: "12px",
                      fontWeight: 600,
                      color: theme.textColor,
                    }}
                  >
                    {props.version}
                  </span>
                ) : null}
              </Text>
            </Column>
            {props.releaseDate ? (
              <Column align="right" style={{ verticalAlign: "middle" }}>
                <Text
                  style={{
                    margin: 0,
                    fontSize: "12px",
                    color: theme.mutedTextColor,
                    textAlign: "right",
                  }}
                >
                  {props.releaseDate}
                </Text>
              </Column>
            ) : null}
          </Row>
          <Heading
            as="h3"
            style={{
              margin: "0 0 8px 0",
              fontSize: "17px",
              lineHeight: "24px",
              fontWeight: 700,
              color: theme.textColor,
            }}
          >
            {props.headline}
          </Heading>
          <Text
            style={{
              margin: props.imageUrl || (props.linkLabel && props.linkHref) ? "0 0 14px 0" : "0",
              fontSize: "14px",
              lineHeight: "22px",
              color: theme.mutedTextColor,
            }}
          >
            {props.summary}
          </Text>
          {props.imageUrl ? (
            <Img
              src={props.imageUrl}
              alt={props.imageAlt ?? props.headline}
              width="496"
              style={{
                display: "block",
                width: "100%",
                height: "auto",
                borderRadius: `${innerRadius(theme.borderRadius)}px`,
                border: `1px solid ${theme.borderColor}`,
                marginBottom: props.linkLabel && props.linkHref ? "14px" : "0",
              }}
            />
          ) : null}
          {props.linkLabel && props.linkHref ? (
            <Text style={{ margin: 0, fontSize: "13px" }}>
              <Link
                href={props.linkHref}
                style={{
                  color: theme.accentColor,
                  fontWeight: 600,
                  textDecoration: "underline",
                }}
              >
                {props.linkLabel} →
              </Link>
            </Text>
          ) : null}
        </Section>
      );
    },
  };
}
