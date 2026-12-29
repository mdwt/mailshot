import * as React from "react";
import { Button, Column, Hr, Img, Link, Row, Section, Text } from "@react-email/components";
import type { EmailBrandTheme } from "@mailshot/shared";

const TONE_STYLES = {
  neutral: { bg: "#f4f4f5", border: "#d4d4d8", title: "#18181b" },
  info: { bg: "#eff6ff", border: "#93c5fd", title: "#1e3a8a" },
  success: { bg: "#f0fdf4", border: "#86efac", title: "#14532d" },
  warning: { bg: "#fffbeb", border: "#fcd34d", title: "#78350f" },
} as const;

export function createStandardComponents(theme: EmailBrandTheme) {
  return {
    BrandHeader: ({
      props,
    }: {
      props: {
        companyName?: string;
        logoUrl?: string;
        tagline?: string;
        linkLabel?: string;
        linkHref?: string;
      };
    }) => {
      const name = props.companyName || theme.companyName;
      const logo = props.logoUrl || theme.logoUrl;
      return (
        <Section style={{ paddingBottom: "20px", borderBottom: `1px solid ${theme.borderColor}` }}>
          <Row>
            <Column>
              {logo ? (
                <Img
                  src={logo}
                  alt={name}
                  height="28"
                  style={{ display: "block", maxHeight: "28px", width: "auto" }}
                />
              ) : (
                <Text
                  style={{
                    margin: 0,
                    fontSize: "16px",
                    fontWeight: 700,
                    letterSpacing: "-0.02em",
                    color: theme.textColor,
                  }}
                >
                  {name}
                </Text>
              )}
              {props.tagline ? (
                <Text
                  style={{
                    margin: "2px 0 0 0",
                    fontSize: "12px",
                    color: theme.mutedTextColor,
                  }}
                >
                  {props.tagline}
                </Text>
              ) : null}
            </Column>
            {props.linkLabel && props.linkHref ? (
              <Column align="right" style={{ verticalAlign: "middle" }}>
                <Link
                  href={props.linkHref}
                  style={{
                    fontSize: "13px",
                    color: theme.mutedTextColor,
                    textDecoration: "underline",
                  }}
                >
                  {props.linkLabel}
                </Link>
              </Column>
            ) : null}
          </Row>
        </Section>
      );
    },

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
    }) => {
      const variant = props.variant ?? "primary";
      const bg =
        variant === "primary"
          ? theme.accentColor
          : variant === "secondary"
            ? "#f4f4f5"
            : "transparent";
      const color = variant === "primary" ? theme.accentTextColor : theme.textColor;
      const border =
        variant === "outline"
          ? `1px solid ${theme.borderColor}`
          : variant === "secondary"
            ? "1px solid #e4e4e7"
            : `1px solid ${theme.accentColor}`;

      return (
        <Section
          style={{
            marginTop: "20px",
            marginBottom: "20px",
            textAlign: props.align ?? "left",
          }}
        >
          <Button
            href={props.href}
            style={{
              backgroundColor: bg,
              color,
              border,
              borderRadius: `${Math.min(theme.borderRadius, 12)}px`,
              fontSize: "14px",
              fontWeight: 600,
              textDecoration: "none",
              padding: "11px 20px",
              display: props.fullWidth ? "block" : "inline-block",
              textAlign: "center",
            }}
          >
            {props.label}
          </Button>
        </Section>
      );
    },

    Callout: ({
      props,
    }: {
      props: {
        title?: string;
        body: string;
        tone?: "neutral" | "info" | "success" | "warning";
      };
    }) => {
      const tone = TONE_STYLES[props.tone ?? "neutral"];
      return (
        <Section
          style={{
            backgroundColor: tone.bg,
            borderLeft: `3px solid ${tone.border}`,
            borderRadius: `${Math.max(theme.borderRadius - 2, 4)}px`,
            padding: "14px 16px",
            marginTop: "16px",
            marginBottom: "16px",
          }}
        >
          {props.title ? (
            <Text
              style={{
                margin: "0 0 4px 0",
                fontSize: "14px",
                fontWeight: 600,
                color: tone.title,
              }}
            >
              {props.title}
            </Text>
          ) : null}
          <Text
            style={{
              margin: 0,
              fontSize: "14px",
              lineHeight: "22px",
              color: theme.textColor,
            }}
          >
            {props.body}
          </Text>
        </Section>
      );
    },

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
              fontSize: "13px",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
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
                }}
              >
                {item.value}
              </Text>
            </Column>
          </Row>
        ))}
      </Section>
    ),

    CodeBox: ({ props }: { props: { label?: string; code: string; helperText?: string } }) => (
      <Section
        style={{
          backgroundColor: "#f4f4f5",
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${theme.borderRadius}px`,
          padding: "18px 20px",
          marginTop: "16px",
          marginBottom: "16px",
          textAlign: "center",
        }}
      >
        {props.label ? (
          <Text
            style={{
              margin: "0 0 6px 0",
              fontSize: "12px",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: theme.mutedTextColor,
            }}
          >
            {props.label}
          </Text>
        ) : null}
        <Text
          style={{
            margin: 0,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            fontSize: "24px",
            fontWeight: 700,
            letterSpacing: "0.14em",
            color: theme.textColor,
          }}
        >
          {props.code}
        </Text>
        {props.helperText ? (
          <Text
            style={{
              margin: "8px 0 0 0",
              fontSize: "12px",
              color: theme.mutedTextColor,
            }}
          >
            {props.helperText}
          </Text>
        ) : null}
      </Section>
    ),

    Spacer: ({ props }: { props: { height: number } }) => (
      <Section style={{ height: `${props.height}px`, lineHeight: `${props.height}px` }}>
        &nbsp;
      </Section>
    ),

    EmailFooter: ({
      props,
    }: {
      props: {
        companyName?: string;
        physicalAddress?: string;
        unsubscribeLabel?: string;
        unsubscribeUrl?: string;
        note?: string;
        links?: Array<{ label: string; href: string }>;
      };
    }) => {
      const company = props.companyName || theme.companyName;
      const address = props.physicalAddress ?? theme.physicalAddress;
      const links = props.links ?? theme.footerLinks ?? [];
      const unsubUrl = props.unsubscribeUrl ?? "{{ unsubscribeUrl }}";
      const unsubLabel = props.unsubscribeLabel ?? "Unsubscribe";

      return (
        <Section style={{ marginTop: "28px" }}>
          <Hr style={{ borderColor: theme.borderColor, margin: "0 0 20px 0" }} />
          {props.note ? (
            <Text
              style={{
                margin: "0 0 10px 0",
                fontSize: "12px",
                lineHeight: "18px",
                color: theme.mutedTextColor,
              }}
            >
              {props.note}
            </Text>
          ) : null}
          <Text
            style={{
              margin: "0 0 6px 0",
              fontSize: "12px",
              lineHeight: "18px",
              color: theme.mutedTextColor,
            }}
          >
            © {"{{ currentYear }}"} {company}
            {address ? ` · ${address}` : ""}
          </Text>
          <Text
            style={{
              margin: 0,
              fontSize: "12px",
              lineHeight: "18px",
              color: theme.mutedTextColor,
            }}
          >
            {links.map((l, idx) => (
              <React.Fragment key={`${l.label}-${idx}`}>
                <Link
                  href={l.href}
                  style={{ color: theme.mutedTextColor, textDecoration: "underline" }}
                >
                  {l.label}
                </Link>
                {" · "}
              </React.Fragment>
            ))}
            <Link
              href={unsubUrl}
              style={{ color: theme.mutedTextColor, textDecoration: "underline" }}
            >
              {unsubLabel}
            </Link>
          </Text>
        </Section>
      );
    },
  };
}
