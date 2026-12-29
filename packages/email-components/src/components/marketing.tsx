import * as React from "react";
import { Button, Column, Heading, Img, Link, Row, Section, Text } from "@react-email/components";
import type { EmailBrandTheme } from "@mailshot/shared";

export function createMarketingComponents(theme: EmailBrandTheme) {
  return {
    AnnouncementBanner: ({
      props,
    }: {
      props: {
        eyebrow?: string;
        text: string;
        linkLabel?: string;
        linkHref?: string;
      };
    }) => (
      <Section
        style={{
          backgroundColor: "#fafaf9",
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${Math.max(theme.borderRadius - 2, 4)}px`,
          padding: "10px 14px",
          marginTop: "16px",
          marginBottom: "16px",
        }}
      >
        <Text
          style={{
            margin: 0,
            fontSize: "13px",
            lineHeight: "20px",
            color: theme.textColor,
          }}
        >
          {props.eyebrow ? (
            <strong style={{ color: theme.accentColor, marginRight: "6px" }}>
              {props.eyebrow}
            </strong>
          ) : null}
          {props.text}
          {props.linkLabel && props.linkHref ? (
            <>
              {" "}
              <Link
                href={props.linkHref}
                style={{
                  color: theme.accentColor,
                  fontWeight: 600,
                  textDecoration: "underline",
                }}
              >
                {props.linkLabel}
              </Link>
            </>
          ) : null}
        </Text>
      </Section>
    ),

    Hero: ({
      props,
    }: {
      props: {
        eyebrow?: string;
        headline: string;
        body: string;
        ctaLabel?: string;
        ctaHref?: string;
        secondaryLabel?: string;
        secondaryHref?: string;
        imageUrl?: string;
        imageAlt?: string;
        align?: "left" | "center";
      };
    }) => {
      const align = props.align ?? "left";
      return (
        <Section style={{ paddingTop: "24px", paddingBottom: "16px", textAlign: align }}>
          {props.eyebrow ? (
            <Text
              style={{
                margin: "0 0 8px 0",
                fontSize: "12px",
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: theme.accentColor,
              }}
            >
              {props.eyebrow}
            </Text>
          ) : null}
          <Heading
            as="h1"
            style={{
              margin: "0 0 12px 0",
              fontSize: "26px",
              lineHeight: "34px",
              fontWeight: 700,
              letterSpacing: "-0.025em",
              color: theme.textColor,
            }}
          >
            {props.headline}
          </Heading>
          <Text
            style={{
              margin: "0 0 20px 0",
              fontSize: "15px",
              lineHeight: "24px",
              color: theme.mutedTextColor,
            }}
          >
            {props.body}
          </Text>
          {props.ctaLabel && props.ctaHref ? (
            <Section style={{ marginBottom: props.imageUrl ? "22px" : "4px" }}>
              <Button
                href={props.ctaHref}
                style={{
                  backgroundColor: theme.accentColor,
                  color: theme.accentTextColor,
                  borderRadius: `${Math.min(theme.borderRadius, 12)}px`,
                  fontSize: "14px",
                  fontWeight: 600,
                  textDecoration: "none",
                  padding: "11px 20px",
                  display: "inline-block",
                }}
              >
                {props.ctaLabel}
              </Button>
              {props.secondaryLabel && props.secondaryHref ? (
                <Link
                  href={props.secondaryHref}
                  style={{
                    marginLeft: "16px",
                    fontSize: "14px",
                    fontWeight: 500,
                    color: theme.textColor,
                    textDecoration: "underline",
                  }}
                >
                  {props.secondaryLabel}
                </Link>
              ) : null}
            </Section>
          ) : null}
          {props.imageUrl ? (
            <Img
              src={props.imageUrl}
              alt={props.imageAlt ?? props.headline}
              width="560"
              style={{
                display: "block",
                width: "100%",
                maxWidth: "560px",
                height: "auto",
                borderRadius: `${theme.borderRadius}px`,
                border: `1px solid ${theme.borderColor}`,
              }}
            />
          ) : null}
        </Section>
      );
    },

    FeatureGrid: ({
      props,
    }: {
      props: {
        heading?: string;
        columns?: "1" | "2";
        items: Array<{
          title: string;
          description: string;
          linkLabel?: string;
          linkHref?: string;
        }>;
      };
    }) => {
      const cols = props.columns === "2" ? 2 : 1;
      const rows: Array<typeof props.items> = [];
      for (let i = 0; i < props.items.length; i += cols) {
        rows.push(props.items.slice(i, i + cols));
      }

      return (
        <Section style={{ marginTop: "20px", marginBottom: "20px" }}>
          {props.heading ? (
            <Heading
              as="h2"
              style={{
                margin: "0 0 14px 0",
                fontSize: "17px",
                lineHeight: "24px",
                fontWeight: 600,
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
                    width: cols === 2 ? "50%" : "100%",
                    verticalAlign: "top",
                    paddingRight: cols === 2 && colIdx === 0 ? "8px" : undefined,
                    paddingLeft: cols === 2 && colIdx === 1 ? "8px" : undefined,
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
                          style={{ color: theme.accentColor, textDecoration: "underline" }}
                        >
                          {item.linkLabel}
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

    StatsStrip: ({
      props,
    }: {
      props: {
        heading?: string;
        stats: Array<{ label: string; value: string; delta?: string }>;
      };
    }) => (
      <Section
        style={{
          borderTop: `1px solid ${theme.borderColor}`,
          borderBottom: `1px solid ${theme.borderColor}`,
          padding: "18px 0",
          marginTop: "20px",
          marginBottom: "20px",
        }}
      >
        {props.heading ? (
          <Text
            style={{
              margin: "0 0 12px 0",
              fontSize: "12px",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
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
                paddingLeft: idx > 0 ? "16px" : undefined,
                paddingRight: idx < props.stats.length - 1 ? "16px" : undefined,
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
                  fontSize: "22px",
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                  color: theme.textColor,
                }}
              >
                {stat.value}
              </Text>
              {stat.delta ? (
                <Text
                  style={{
                    margin: "2px 0 0 0",
                    fontSize: "12px",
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
    ),

    Testimonial: ({ props }: { props: { quote: string; author: string; role?: string } }) => (
      <Section
        style={{
          borderLeft: `3px solid ${theme.accentColor}`,
          padding: "4px 0 4px 16px",
          marginTop: "20px",
          marginBottom: "20px",
        }}
      >
        <Text
          style={{
            margin: "0 0 8px 0",
            fontSize: "15px",
            lineHeight: "24px",
            fontStyle: "italic",
            color: theme.textColor,
          }}
        >
          “{props.quote}”
        </Text>
        <Text style={{ margin: 0, fontSize: "13px", color: theme.mutedTextColor }}>
          <strong style={{ color: theme.textColor }}>{props.author}</strong>
          {props.role ? ` · ${props.role}` : ""}
        </Text>
      </Section>
    ),

    OfferCard: ({
      props,
    }: {
      props: {
        badge?: string;
        title: string;
        description: string;
        code?: string;
        expiresText?: string;
        ctaLabel: string;
        ctaHref: string;
      };
    }) => (
      <Section
        style={{
          backgroundColor: "#fafaf9",
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${theme.borderRadius}px`,
          padding: "22px 24px",
          marginTop: "20px",
          marginBottom: "20px",
        }}
      >
        {props.badge ? (
          <Text
            style={{
              margin: "0 0 6px 0",
              fontSize: "11px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: theme.accentColor,
            }}
          >
            {props.badge}
          </Text>
        ) : null}
        <Heading
          as="h2"
          style={{
            margin: "0 0 8px 0",
            fontSize: "20px",
            lineHeight: "28px",
            fontWeight: 700,
            color: theme.textColor,
          }}
        >
          {props.title}
        </Heading>
        <Text
          style={{
            margin: "0 0 16px 0",
            fontSize: "14px",
            lineHeight: "22px",
            color: theme.mutedTextColor,
          }}
        >
          {props.description}
        </Text>
        {props.code ? (
          <Text
            style={{
              margin: "0 0 16px 0",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              fontSize: "14px",
              fontWeight: 700,
              color: theme.textColor,
              backgroundColor: theme.surfaceColor,
              border: `1px dashed ${theme.borderColor}`,
              borderRadius: "6px",
              padding: "8px 12px",
              display: "inline-block",
            }}
          >
            Use code: {props.code}
          </Text>
        ) : null}
        <Section style={{ marginTop: "4px" }}>
          <Button
            href={props.ctaHref}
            style={{
              backgroundColor: theme.accentColor,
              color: theme.accentTextColor,
              borderRadius: `${Math.min(theme.borderRadius, 12)}px`,
              fontSize: "14px",
              fontWeight: 600,
              textDecoration: "none",
              padding: "11px 20px",
              display: "inline-block",
            }}
          >
            {props.ctaLabel}
          </Button>
        </Section>
        {props.expiresText ? (
          <Text style={{ margin: "10px 0 0 0", fontSize: "12px", color: theme.mutedTextColor }}>
            {props.expiresText}
          </Text>
        ) : null}
      </Section>
    ),

    ProductShowcase: ({
      props,
    }: {
      props: {
        title: string;
        description: string;
        imageUrl: string;
        imageAlt: string;
        price?: string;
        ctaLabel?: string;
        ctaHref?: string;
      };
    }) => (
      <Section
        style={{
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${theme.borderRadius}px`,
          padding: "18px",
          marginTop: "20px",
          marginBottom: "20px",
          backgroundColor: theme.surfaceColor,
        }}
      >
        <Img
          src={props.imageUrl}
          alt={props.imageAlt}
          width="524"
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            borderRadius: `${Math.max(theme.borderRadius - 2, 4)}px`,
            marginBottom: "14px",
          }}
        />
        <Row>
          <Column>
            <Text
              style={{
                margin: "0 0 4px 0",
                fontSize: "16px",
                fontWeight: 600,
                color: theme.textColor,
              }}
            >
              {props.title}
            </Text>
          </Column>
          {props.price ? (
            <Column align="right">
              <Text
                style={{
                  margin: "0 0 4px 0",
                  fontSize: "15px",
                  fontWeight: 700,
                  color: theme.textColor,
                }}
              >
                {props.price}
              </Text>
            </Column>
          ) : null}
        </Row>
        <Text
          style={{
            margin: "0 0 14px 0",
            fontSize: "14px",
            lineHeight: "22px",
            color: theme.mutedTextColor,
          }}
        >
          {props.description}
        </Text>
        {props.ctaLabel && props.ctaHref ? (
          <Button
            href={props.ctaHref}
            style={{
              backgroundColor: theme.accentColor,
              color: theme.accentTextColor,
              borderRadius: `${Math.min(theme.borderRadius, 12)}px`,
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
              padding: "9px 16px",
              display: "inline-block",
            }}
          >
            {props.ctaLabel}
          </Button>
        ) : null}
      </Section>
    ),

    AuthorSignoff: ({
      props,
    }: {
      props: {
        greeting?: string;
        name: string;
        role?: string;
        psNote?: string;
      };
    }) => (
      <Section style={{ marginTop: "24px", marginBottom: "8px" }}>
        <Text
          style={{
            margin: "0 0 4px 0",
            fontSize: "14px",
            lineHeight: "22px",
            color: theme.mutedTextColor,
          }}
        >
          {props.greeting ?? "Best,"}
        </Text>
        <Text
          style={{
            margin: 0,
            fontSize: "14px",
            fontWeight: 600,
            color: theme.textColor,
          }}
        >
          {props.name}
        </Text>
        {props.role ? (
          <Text
            style={{
              margin: "2px 0 0 0",
              fontSize: "13px",
              color: theme.mutedTextColor,
            }}
          >
            {props.role}
          </Text>
        ) : null}
        {props.psNote ? (
          <Text
            style={{
              margin: "14px 0 0 0",
              fontSize: "13px",
              lineHeight: "20px",
              color: theme.mutedTextColor,
            }}
          >
            <strong style={{ color: theme.textColor }}>P.S.</strong> {props.psNote}
          </Text>
        ) : null}
      </Section>
    ),
  };
}
