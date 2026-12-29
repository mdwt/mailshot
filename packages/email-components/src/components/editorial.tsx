import * as React from "react";
import { Column, Heading, Img, Link, Row, Section, Text } from "@react-email/components";
import type { EmailBrandTheme } from "@mailshot/shared";
import { CALLOUT_TONES, innerRadius } from "./helpers.js";

export interface CalloutBoxProps {
  title?: string;
  body: string;
  tone?: "info" | "tip" | "success" | "warning" | "neutral";
  ctaLabel?: string;
  ctaHref?: string;
}

export interface SignatureBlockProps {
  greeting?: string;
  name: string;
  role?: string;
  avatarUrl?: string;
  psNote?: string;
}

export function createEditorialComponents(theme: EmailBrandTheme) {
  const CalloutBox = ({ props }: { props: CalloutBoxProps }) => {
    const tone = CALLOUT_TONES[props.tone ?? "neutral"];
    return (
      <Section
        style={{
          backgroundColor: tone.bg,
          borderLeft: `3px solid ${tone.border}`,
          borderRadius: `${innerRadius(theme.borderRadius)}px`,
          padding: "14px 16px",
          marginTop: "18px",
          marginBottom: "18px",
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
        {props.ctaLabel && props.ctaHref ? (
          <Text style={{ margin: "8px 0 0 0", fontSize: "13px" }}>
            <Link
              href={props.ctaHref}
              style={{
                color: tone.title,
                fontWeight: 600,
                textDecoration: "underline",
              }}
            >
              {props.ctaLabel} →
            </Link>
          </Text>
        ) : null}
      </Section>
    );
  };

  const SignatureBlock = ({ props }: { props: SignatureBlockProps }) => (
    <Section style={{ marginTop: "24px", marginBottom: "12px" }}>
      <Text
        style={{
          margin: "0 0 10px 0",
          fontSize: "14px",
          lineHeight: "22px",
          color: theme.mutedTextColor,
        }}
      >
        {props.greeting ?? "Best,"}
      </Text>
      <Row>
        {props.avatarUrl ? (
          <Column style={{ width: "48px", verticalAlign: "middle", paddingRight: "12px" }}>
            <Img
              src={props.avatarUrl}
              alt={props.name}
              width="40"
              height="40"
              style={{
                display: "block",
                width: "40px",
                height: "40px",
                borderRadius: "999px",
                objectFit: "cover",
              }}
            />
          </Column>
        ) : null}
        <Column style={{ verticalAlign: "middle" }}>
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
        </Column>
      </Row>
      {props.psNote ? (
        <Text
          style={{
            margin: "16px 0 0 0",
            fontSize: "13px",
            lineHeight: "21px",
            color: theme.mutedTextColor,
            borderTop: `1px solid ${theme.borderColor}`,
            paddingTop: "12px",
          }}
        >
          <strong style={{ color: theme.textColor }}>P.S.</strong> {props.psNote}
        </Text>
      ) : null}
    </Section>
  );

  return {
    EditorialParagraph: ({
      props,
    }: {
      props: {
        variant?: "lead" | "body" | "note";
        kicker?: string;
        heading?: string;
        paragraphs: string[];
        accentBorder?: boolean;
        dropCap?: boolean;
      };
    }) => {
      const variant = props.variant ?? "body";
      const fontSize = variant === "lead" ? "16px" : variant === "note" ? "13px" : "15px";
      const lineHeight = variant === "lead" ? "26px" : variant === "note" ? "21px" : "25px";
      const textColor = variant === "note" ? theme.mutedTextColor : theme.textColor;

      return (
        <Section
          style={{
            marginTop: "16px",
            marginBottom: "16px",
            borderLeft: props.accentBorder ? `3px solid ${theme.accentColor}` : undefined,
            paddingLeft: props.accentBorder ? "16px" : undefined,
          }}
        >
          {props.kicker ? (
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
              {props.kicker}
            </Text>
          ) : null}
          {props.heading ? (
            <Heading
              as="h2"
              style={{
                margin: "0 0 10px 0",
                fontSize: "19px",
                lineHeight: "26px",
                fontWeight: 700,
                letterSpacing: "-0.015em",
                color: theme.textColor,
              }}
            >
              {props.heading}
            </Heading>
          ) : null}
          {props.paragraphs.map((para, idx) => {
            const isDropCap = Boolean(props.dropCap && idx === 0 && para.length > 1);
            return (
              <Text
                key={idx}
                style={{
                  margin: idx < props.paragraphs.length - 1 ? "0 0 14px 0" : "0",
                  fontSize,
                  lineHeight,
                  color: textColor,
                }}
              >
                {isDropCap ? (
                  <>
                    <span
                      style={{
                        fontSize: "28px",
                        lineHeight: "24px",
                        fontWeight: 700,
                        color: theme.accentColor,
                        marginRight: "4px",
                      }}
                    >
                      {para.charAt(0)}
                    </span>
                    {para.slice(1)}
                  </>
                ) : (
                  para
                )}
              </Text>
            );
          })}
        </Section>
      );
    },

    TwoColumnText: ({
      props,
    }: {
      props: {
        heading?: string;
        leftTitle: string;
        leftBody: string;
        rightTitle: string;
        rightBody: string;
        surface?: "plain" | "tinted";
      };
    }) => {
      const tinted = props.surface === "tinted";
      const cellBoxStyle = tinted
        ? {
            backgroundColor: "#fafaf9",
            border: `1px solid ${theme.borderColor}`,
            borderRadius: `${theme.borderRadius}px`,
            padding: "16px",
          }
        : undefined;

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
          <Row>
            <Column style={{ width: "50%", verticalAlign: "top", paddingRight: "10px" }}>
              <Section style={cellBoxStyle}>
                <Text
                  style={{
                    margin: "0 0 6px 0",
                    fontSize: "14px",
                    fontWeight: 600,
                    color: theme.textColor,
                  }}
                >
                  {props.leftTitle}
                </Text>
                <Text
                  style={{
                    margin: 0,
                    fontSize: "13px",
                    lineHeight: "21px",
                    color: theme.mutedTextColor,
                  }}
                >
                  {props.leftBody}
                </Text>
              </Section>
            </Column>
            <Column style={{ width: "50%", verticalAlign: "top", paddingLeft: "10px" }}>
              <Section style={cellBoxStyle}>
                <Text
                  style={{
                    margin: "0 0 6px 0",
                    fontSize: "14px",
                    fontWeight: 600,
                    color: theme.textColor,
                  }}
                >
                  {props.rightTitle}
                </Text>
                <Text
                  style={{
                    margin: 0,
                    fontSize: "13px",
                    lineHeight: "21px",
                    color: theme.mutedTextColor,
                  }}
                >
                  {props.rightBody}
                </Text>
              </Section>
            </Column>
          </Row>
        </Section>
      );
    },

    CalloutBox,
    // Backward-compatible alias
    Callout: CalloutBox,

    PullQuote: ({
      props,
    }: {
      props: {
        quote: string;
        author?: string;
        role?: string;
        align?: "left" | "center";
      };
    }) => {
      const align = props.align ?? "left";
      return (
        <Section
          style={{
            borderLeft: align === "left" ? `4px solid ${theme.accentColor}` : undefined,
            borderTop: align === "center" ? `2px solid ${theme.accentColor}` : undefined,
            borderBottom: align === "center" ? `1px solid ${theme.borderColor}` : undefined,
            padding: align === "left" ? "6px 0 6px 20px" : "20px 16px",
            marginTop: "22px",
            marginBottom: "22px",
            textAlign: align,
          }}
        >
          <Text
            style={{
              margin: props.author ? "0 0 10px 0" : "0",
              fontSize: "19px",
              lineHeight: "29px",
              fontWeight: 500,
              fontStyle: "italic",
              letterSpacing: "-0.01em",
              color: theme.textColor,
            }}
          >
            “{props.quote}”
          </Text>
          {props.author ? (
            <Text style={{ margin: 0, fontSize: "13px", color: theme.mutedTextColor }}>
              <strong style={{ color: theme.textColor }}>{props.author}</strong>
              {props.role ? ` — ${props.role}` : ""}
            </Text>
          ) : null}
        </Section>
      );
    },

    Checklist: ({
      props,
    }: {
      props: {
        heading?: string;
        style?: "check" | "numbered" | "bullet";
        items: Array<{ title: string; description?: string }>;
      };
    }) => {
      const listStyle = props.style ?? "check";
      return (
        <Section style={{ marginTop: "18px", marginBottom: "18px" }}>
          {props.heading ? (
            <Heading
              as="h2"
              style={{
                margin: "0 0 12px 0",
                fontSize: "16px",
                lineHeight: "24px",
                fontWeight: 600,
                color: theme.textColor,
              }}
            >
              {props.heading}
            </Heading>
          ) : null}
          {props.items.map((item, idx) => {
            const marker =
              listStyle === "numbered" ? `${idx + 1}` : listStyle === "bullet" ? "•" : "✓";
            return (
              <Row
                key={`${item.title}-${idx}`}
                style={{ marginBottom: idx < props.items.length - 1 ? "10px" : "0" }}
              >
                <Column style={{ width: "28px", verticalAlign: "top", paddingTop: "2px" }}>
                  <Text
                    style={{
                      margin: 0,
                      width: "20px",
                      height: "20px",
                      lineHeight: "20px",
                      textAlign: "center",
                      fontSize: listStyle === "bullet" ? "16px" : "11px",
                      fontWeight: 700,
                      borderRadius: "999px",
                      backgroundColor: listStyle === "bullet" ? "transparent" : "#f4f4f5",
                      color: theme.accentColor,
                    }}
                  >
                    {marker}
                  </Text>
                </Column>
                <Column style={{ verticalAlign: "top" }}>
                  <Text
                    style={{
                      margin: 0,
                      fontSize: "14px",
                      lineHeight: "22px",
                      color: theme.textColor,
                    }}
                  >
                    <strong>{item.title}</strong>
                    {item.description ? (
                      <span style={{ color: theme.mutedTextColor }}> — {item.description}</span>
                    ) : null}
                  </Text>
                </Column>
              </Row>
            );
          })}
        </Section>
      );
    },

    SignatureBlock,
    // Backward-compatible alias
    AuthorSignoff: SignatureBlock,
  };
}
