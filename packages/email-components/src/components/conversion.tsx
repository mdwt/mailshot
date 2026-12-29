import * as React from "react";
import {
  Button,
  Column,
  Heading,
  Hr,
  Img,
  Link,
  Row,
  Section,
  Text,
} from "@react-email/components";
import type { EmailBrandTheme } from "@mailshot/shared";
import { buttonStyle, clampRadius, innerRadius, MONO_FONT } from "./helpers.js";

export interface TestimonialCardProps {
  quote: string;
  author: string;
  role?: string;
  avatarUrl?: string;
  rating?: number;
}

export interface CodeOtpBoxProps {
  label?: string;
  code: string;
  expiryNote?: string;
  helperText?: string;
}

export function createConversionComponents(theme: EmailBrandTheme) {
  const TestimonialCard = ({ props }: { props: TestimonialCardProps }) => {
    const rating =
      typeof props.rating === "number" ? Math.max(1, Math.min(5, Math.round(props.rating))) : null;

    return (
      <Section
        style={{
          backgroundColor: "#fafaf9",
          border: `1px solid ${theme.borderColor}`,
          borderLeft: `3px solid ${theme.accentColor}`,
          borderRadius: `${theme.borderRadius}px`,
          padding: "18px 20px",
          marginTop: "20px",
          marginBottom: "20px",
        }}
      >
        {rating ? (
          <Text
            style={{
              margin: "0 0 8px 0",
              fontSize: "14px",
              letterSpacing: "2px",
              color: theme.accentColor,
            }}
          >
            {"★".repeat(rating)}
            {"☆".repeat(5 - rating)}
          </Text>
        ) : null}
        <Text
          style={{
            margin: "0 0 12px 0",
            fontSize: "15px",
            lineHeight: "24px",
            fontStyle: "italic",
            color: theme.textColor,
          }}
        >
          “{props.quote}”
        </Text>
        <Row>
          {props.avatarUrl ? (
            <Column style={{ width: "44px", verticalAlign: "middle", paddingRight: "10px" }}>
              <Img
                src={props.avatarUrl}
                alt={props.author}
                width="36"
                height="36"
                style={{
                  display: "block",
                  width: "36px",
                  height: "36px",
                  borderRadius: "999px",
                  objectFit: "cover",
                }}
              />
            </Column>
          ) : null}
          <Column style={{ verticalAlign: "middle" }}>
            <Text style={{ margin: 0, fontSize: "13px", fontWeight: 600, color: theme.textColor }}>
              {props.author}
            </Text>
            {props.role ? (
              <Text style={{ margin: "2px 0 0 0", fontSize: "12px", color: theme.mutedTextColor }}>
                {props.role}
              </Text>
            ) : null}
          </Column>
        </Row>
      </Section>
    );
  };

  const CodeOtpBox = ({ props }: { props: CodeOtpBoxProps }) => {
    const note = props.expiryNote ?? props.helperText;
    return (
      <Section
        style={{
          backgroundColor: "#f4f4f5",
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${theme.borderRadius}px`,
          padding: "20px 22px",
          marginTop: "18px",
          marginBottom: "18px",
          textAlign: "center",
        }}
      >
        {props.label ? (
          <Text
            style={{
              margin: "0 0 8px 0",
              fontSize: "11px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: theme.mutedTextColor,
            }}
          >
            {props.label}
          </Text>
        ) : null}
        <Text
          style={{
            margin: 0,
            fontFamily: MONO_FONT,
            fontSize: "26px",
            fontWeight: 700,
            letterSpacing: "0.18em",
            color: theme.textColor,
          }}
        >
          {props.code}
        </Text>
        {note ? (
          <Text
            style={{
              margin: "8px 0 0 0",
              fontSize: "12px",
              color: theme.mutedTextColor,
            }}
          >
            {note}
          </Text>
        ) : null}
      </Section>
    );
  };

  return {
    CtaBanner: ({
      props,
    }: {
      props: {
        eyebrow?: string;
        headline: string;
        body?: string;
        ctaLabel: string;
        ctaHref: string;
        tone?: "dark" | "accent" | "tinted";
        align?: "left" | "center";
      };
    }) => {
      const tone = props.tone ?? "dark";
      const align = props.align ?? "center";
      const bg = tone === "dark" ? "#18181b" : tone === "accent" ? theme.accentColor : "#f4f4f5";
      const isDarkBg = tone === "dark" || tone === "accent";
      const titleColor =
        tone === "dark" ? "#ffffff" : tone === "accent" ? theme.accentTextColor : theme.textColor;
      const bodyColor =
        tone === "dark"
          ? "#d4d4d8"
          : tone === "accent"
            ? theme.accentTextColor
            : theme.mutedTextColor;

      return (
        <Section
          style={{
            backgroundColor: bg,
            border: tone === "tinted" ? `1px solid ${theme.borderColor}` : undefined,
            borderRadius: `${clampRadius(theme.borderRadius, 12)}px`,
            padding: "28px 24px",
            marginTop: "22px",
            marginBottom: "22px",
            textAlign: align,
          }}
        >
          {props.eyebrow ? (
            <Text
              style={{
                margin: "0 0 6px 0",
                fontSize: "11px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: isDarkBg ? "#d4d4d8" : theme.accentColor,
              }}
            >
              {props.eyebrow}
            </Text>
          ) : null}
          <Heading
            as="h2"
            style={{
              margin: props.body ? "0 0 8px 0" : "0 0 18px 0",
              fontSize: "21px",
              lineHeight: "28px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: titleColor,
            }}
          >
            {props.headline}
          </Heading>
          {props.body ? (
            <Text
              style={{
                margin: "0 0 18px 0",
                fontSize: "14px",
                lineHeight: "22px",
                color: bodyColor,
              }}
            >
              {props.body}
            </Text>
          ) : null}
          <Button
            href={props.ctaHref}
            style={buttonStyle(theme, isDarkBg ? "inverted" : "primary")}
          >
            {props.ctaLabel}
          </Button>
        </Section>
      );
    },

    ButtonGroup: ({
      props,
    }: {
      props: {
        primaryLabel: string;
        primaryHref: string;
        secondaryLabel?: string;
        secondaryHref?: string;
        align?: "left" | "center";
      };
    }) => {
      const align = props.align ?? "left";
      return (
        <Section style={{ marginTop: "20px", marginBottom: "20px", textAlign: align }}>
          <Button href={props.primaryHref} style={buttonStyle(theme, "primary")}>
            {props.primaryLabel}
          </Button>
          {props.secondaryLabel && props.secondaryHref ? (
            <>
              {"  "}
              <Button
                href={props.secondaryHref}
                style={{
                  ...buttonStyle(theme, "outline"),
                  marginLeft: "8px",
                }}
              >
                {props.secondaryLabel}
              </Button>
            </>
          ) : null}
        </Section>
      );
    },

    // Backward-compatible single CTA button
    CtaButton: ({
      props,
    }: {
      props: {
        label: string;
        href: string;
        variant?: "primary" | "secondary" | "outline";
        align?: "left" | "center";
        fullWidth?: boolean;
      };
    }) => (
      <Section
        style={{
          marginTop: "20px",
          marginBottom: "20px",
          textAlign: props.align ?? "left",
        }}
      >
        <Button
          href={props.href}
          style={buttonStyle(theme, props.variant ?? "primary", Boolean(props.fullWidth))}
        >
          {props.label}
        </Button>
      </Section>
    ),

    TestimonialCard,
    // Backward-compatible alias
    Testimonial: TestimonialCard,

    PricingCard: ({
      props,
    }: {
      props: {
        planName: string;
        badge?: string;
        price: string;
        cadence?: string;
        description?: string;
        features: string[];
        ctaLabel: string;
        ctaHref: string;
        highlighted?: boolean;
      };
    }) => {
      const highlighted = Boolean(props.highlighted);
      return (
        <Section
          style={{
            backgroundColor: highlighted ? "#fafaf9" : theme.surfaceColor,
            border: highlighted
              ? `2px solid ${theme.accentColor}`
              : `1px solid ${theme.borderColor}`,
            borderRadius: `${clampRadius(theme.borderRadius, 12)}px`,
            padding: "22px 24px",
            marginTop: "20px",
            marginBottom: "20px",
          }}
        >
          <Row style={{ marginBottom: "8px" }}>
            <Column style={{ verticalAlign: "middle" }}>
              <Text
                style={{
                  margin: 0,
                  fontSize: "15px",
                  fontWeight: 700,
                  color: theme.textColor,
                }}
              >
                {props.planName}
              </Text>
            </Column>
            {props.badge ? (
              <Column align="right" style={{ verticalAlign: "middle" }}>
                <Text style={{ margin: 0, textAlign: "right" }}>
                  <span
                    style={{
                      display: "inline-block",
                      backgroundColor: theme.accentColor,
                      color: theme.accentTextColor,
                      borderRadius: "999px",
                      fontSize: "10px",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                      padding: "3px 9px",
                    }}
                  >
                    {props.badge}
                  </span>
                </Text>
              </Column>
            ) : null}
          </Row>
          <Text
            style={{
              margin: "0 0 8px 0",
              fontSize: "30px",
              lineHeight: "36px",
              fontWeight: 800,
              letterSpacing: "-0.03em",
              color: theme.textColor,
            }}
          >
            {props.price}
            {props.cadence ? (
              <span
                style={{
                  fontSize: "14px",
                  fontWeight: 500,
                  color: theme.mutedTextColor,
                  marginLeft: "4px",
                }}
              >
                {props.cadence}
              </span>
            ) : null}
          </Text>
          {props.description ? (
            <Text
              style={{
                margin: "0 0 14px 0",
                fontSize: "13px",
                lineHeight: "20px",
                color: theme.mutedTextColor,
              }}
            >
              {props.description}
            </Text>
          ) : null}
          <Hr style={{ borderColor: theme.borderColor, margin: "0 0 14px 0" }} />
          {props.features.map((feat, idx) => (
            <Text
              key={`${feat}-${idx}`}
              style={{
                margin: idx < props.features.length - 1 ? "0 0 8px 0" : "0 0 18px 0",
                fontSize: "13px",
                lineHeight: "20px",
                color: theme.textColor,
              }}
            >
              <strong style={{ color: theme.accentColor, marginRight: "8px" }}>✓</strong>
              {feat}
            </Text>
          ))}
          <Button href={props.ctaHref} style={buttonStyle(theme, "primary", true)}>
            {props.ctaLabel}
          </Button>
        </Section>
      );
    },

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
              fontFamily: MONO_FONT,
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
          <Button href={props.ctaHref} style={buttonStyle(theme, "primary")}>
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

    CodeOtpBox,
    // Backward-compatible alias
    CodeBox: CodeOtpBox,

    ReceiptSummary: ({
      props,
    }: {
      props: {
        title?: string;
        orderNumber?: string;
        date?: string;
        items: Array<{ description: string; amount: string; detail?: string }>;
        subtotal?: string;
        tax?: string;
        totalLabel?: string;
        totalAmount: string;
        ctaLabel?: string;
        ctaHref?: string;
      };
    }) => (
      <Section
        style={{
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${theme.borderRadius}px`,
          padding: "20px 22px",
          marginTop: "20px",
          marginBottom: "20px",
          backgroundColor: theme.surfaceColor,
        }}
      >
        <Row style={{ marginBottom: "14px" }}>
          <Column>
            <Text
              style={{
                margin: 0,
                fontSize: "13px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: theme.textColor,
              }}
            >
              {props.title ?? "Receipt summary"}
            </Text>
            {props.orderNumber ? (
              <Text
                style={{
                  margin: "2px 0 0 0",
                  fontFamily: MONO_FONT,
                  fontSize: "12px",
                  color: theme.mutedTextColor,
                }}
              >
                {props.orderNumber}
              </Text>
            ) : null}
          </Column>
          {props.date ? (
            <Column align="right">
              <Text
                style={{
                  margin: 0,
                  fontSize: "12px",
                  color: theme.mutedTextColor,
                  textAlign: "right",
                }}
              >
                {props.date}
              </Text>
            </Column>
          ) : null}
        </Row>
        {props.items.map((item, idx) => (
          <Row
            key={`${item.description}-${idx}`}
            style={{
              borderTop: `1px solid ${theme.borderColor}`,
              paddingTop: "10px",
              paddingBottom: "10px",
            }}
          >
            <Column style={{ width: "70%", verticalAlign: "top" }}>
              <Text
                style={{
                  margin: 0,
                  fontSize: "13px",
                  fontWeight: 500,
                  color: theme.textColor,
                }}
              >
                {item.description}
              </Text>
              {item.detail ? (
                <Text
                  style={{
                    margin: "2px 0 0 0",
                    fontSize: "12px",
                    color: theme.mutedTextColor,
                  }}
                >
                  {item.detail}
                </Text>
              ) : null}
            </Column>
            <Column align="right" style={{ width: "30%", verticalAlign: "top" }}>
              <Text
                style={{
                  margin: 0,
                  fontSize: "13px",
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                  color: theme.textColor,
                  textAlign: "right",
                }}
              >
                {item.amount}
              </Text>
            </Column>
          </Row>
        ))}
        {props.subtotal ? (
          <Row
            style={{
              borderTop: `1px solid ${theme.borderColor}`,
              paddingTop: "10px",
              paddingBottom: "4px",
            }}
          >
            <Column style={{ width: "70%" }}>
              <Text style={{ margin: 0, fontSize: "13px", color: theme.mutedTextColor }}>
                Subtotal
              </Text>
            </Column>
            <Column align="right" style={{ width: "30%" }}>
              <Text
                style={{
                  margin: 0,
                  fontSize: "13px",
                  fontVariantNumeric: "tabular-nums",
                  color: theme.mutedTextColor,
                  textAlign: "right",
                }}
              >
                {props.subtotal}
              </Text>
            </Column>
          </Row>
        ) : null}
        {props.tax ? (
          <Row style={{ paddingTop: "4px", paddingBottom: "8px" }}>
            <Column style={{ width: "70%" }}>
              <Text style={{ margin: 0, fontSize: "13px", color: theme.mutedTextColor }}>Tax</Text>
            </Column>
            <Column align="right" style={{ width: "30%" }}>
              <Text
                style={{
                  margin: 0,
                  fontSize: "13px",
                  fontVariantNumeric: "tabular-nums",
                  color: theme.mutedTextColor,
                  textAlign: "right",
                }}
              >
                {props.tax}
              </Text>
            </Column>
          </Row>
        ) : null}
        <Row
          style={{
            borderTop: `2px solid ${theme.textColor}`,
            paddingTop: "12px",
          }}
        >
          <Column style={{ width: "65%" }}>
            <Text style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: theme.textColor }}>
              {props.totalLabel ?? "Total paid"}
            </Text>
          </Column>
          <Column align="right" style={{ width: "35%" }}>
            <Text
              style={{
                margin: 0,
                fontSize: "16px",
                fontWeight: 800,
                fontVariantNumeric: "tabular-nums",
                color: theme.textColor,
                textAlign: "right",
              }}
            >
              {props.totalAmount}
            </Text>
          </Column>
        </Row>
        {props.ctaLabel && props.ctaHref ? (
          <Text style={{ margin: "14px 0 0 0", fontSize: "13px" }}>
            <Link
              href={props.ctaHref}
              style={{
                color: theme.accentColor,
                fontWeight: 600,
                textDecoration: "underline",
              }}
            >
              {props.ctaLabel} →
            </Link>
          </Text>
        ) : null}
      </Section>
    ),

    // Backward-compatible structured key-value list
    KeyValueList: ({
      props,
    }: {
      props: {
        title?: string;
        items: Array<{ label: string; value: string }>;
      };
    }) => (
      <Section
        style={{
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${theme.borderRadius}px`,
          padding: "16px 18px",
          marginTop: "16px",
          marginBottom: "16px",
          backgroundColor: theme.surfaceColor,
        }}
      >
        {props.title ? (
          <Text
            style={{
              margin: "0 0 12px 0",
              fontSize: "12px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: theme.mutedTextColor,
            }}
          >
            {props.title}
          </Text>
        ) : null}
        {props.items.map((item, idx) => (
          <Row
            key={`${item.label}-${idx}`}
            style={{
              borderTop: idx > 0 ? `1px solid ${theme.borderColor}` : undefined,
              paddingTop: idx > 0 ? "10px" : undefined,
              paddingBottom: idx < props.items.length - 1 ? "10px" : undefined,
            }}
          >
            <Column style={{ width: "45%" }}>
              <Text style={{ margin: 0, fontSize: "13px", color: theme.mutedTextColor }}>
                {item.label}
              </Text>
            </Column>
            <Column align="right" style={{ width: "55%" }}>
              <Text
                style={{
                  margin: 0,
                  fontSize: "13px",
                  fontWeight: 600,
                  color: theme.textColor,
                  textAlign: "right",
                }}
              >
                {item.value}
              </Text>
            </Column>
          </Row>
        ))}
      </Section>
    ),

    FeedbackPoll: ({
      props,
    }: {
      props: {
        question: string;
        subtext?: string;
        options: Array<{ label: string; href: string }>;
      };
    }) => {
      const colWidth = `${Math.floor(100 / Math.max(1, props.options.length))}%`;
      return (
        <Section
          style={{
            backgroundColor: "#fafaf9",
            border: `1px solid ${theme.borderColor}`,
            borderRadius: `${theme.borderRadius}px`,
            padding: "20px 18px",
            marginTop: "20px",
            marginBottom: "20px",
            textAlign: "center",
          }}
        >
          <Text
            style={{
              margin: props.subtext ? "0 0 4px 0" : "0 0 14px 0",
              fontSize: "15px",
              fontWeight: 700,
              color: theme.textColor,
            }}
          >
            {props.question}
          </Text>
          {props.subtext ? (
            <Text
              style={{
                margin: "0 0 14px 0",
                fontSize: "13px",
                color: theme.mutedTextColor,
              }}
            >
              {props.subtext}
            </Text>
          ) : null}
          <Row>
            {props.options.map((opt, idx) => (
              <Column
                key={`${opt.label}-${idx}`}
                style={{
                  width: colWidth,
                  paddingLeft: idx > 0 ? "4px" : "0",
                  paddingRight: idx < props.options.length - 1 ? "4px" : "0",
                }}
              >
                <Button
                  href={opt.href}
                  style={{
                    backgroundColor: theme.surfaceColor,
                    color: theme.textColor,
                    border: `1px solid ${theme.borderColor}`,
                    borderRadius: `${innerRadius(theme.borderRadius)}px`,
                    fontSize: "13px",
                    fontWeight: 600,
                    textDecoration: "none",
                    padding: "9px 10px",
                    display: "block",
                    textAlign: "center",
                  }}
                >
                  {opt.label}
                </Button>
              </Column>
            ))}
          </Row>
        </Section>
      );
    },

    EventInviteCard: ({
      props,
    }: {
      props: {
        month: string;
        day: string;
        title: string;
        description?: string;
        time: string;
        location?: string;
        host?: string;
        ctaLabel: string;
        ctaHref: string;
      };
    }) => (
      <Section
        style={{
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${clampRadius(theme.borderRadius, 12)}px`,
          padding: "20px",
          marginTop: "20px",
          marginBottom: "20px",
          backgroundColor: theme.surfaceColor,
        }}
      >
        <Row>
          <Column style={{ width: "74px", verticalAlign: "top", paddingRight: "16px" }}>
            <Section
              style={{
                backgroundColor: "#f4f4f5",
                border: `1px solid ${theme.borderColor}`,
                borderRadius: `${innerRadius(theme.borderRadius)}px`,
                padding: "10px 8px",
                textAlign: "center",
              }}
            >
              <Text
                style={{
                  margin: 0,
                  fontSize: "10px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color: theme.accentColor,
                }}
              >
                {props.month}
              </Text>
              <Text
                style={{
                  margin: "2px 0 0 0",
                  fontSize: "24px",
                  lineHeight: "28px",
                  fontWeight: 800,
                  color: theme.textColor,
                }}
              >
                {props.day}
              </Text>
            </Section>
          </Column>
          <Column style={{ verticalAlign: "top" }}>
            <Heading
              as="h3"
              style={{
                margin: "0 0 6px 0",
                fontSize: "17px",
                lineHeight: "24px",
                fontWeight: 700,
                color: theme.textColor,
              }}
            >
              {props.title}
            </Heading>
            <Text
              style={{
                margin: "0 0 6px 0",
                fontSize: "13px",
                fontWeight: 600,
                color: theme.mutedTextColor,
              }}
            >
              {props.time}
              {props.location ? ` — ${props.location}` : ""}
            </Text>
            {props.host ? (
              <Text
                style={{
                  margin: "0 0 8px 0",
                  fontSize: "12px",
                  color: theme.mutedTextColor,
                }}
              >
                Hosted by {props.host}
              </Text>
            ) : null}
            {props.description ? (
              <Text
                style={{
                  margin: "0 0 14px 0",
                  fontSize: "13px",
                  lineHeight: "20px",
                  color: theme.mutedTextColor,
                }}
              >
                {props.description}
              </Text>
            ) : null}
            <Button href={props.ctaHref} style={buttonStyle(theme, "primary")}>
              {props.ctaLabel}
            </Button>
          </Column>
        </Row>
      </Section>
    ),
  };
}
