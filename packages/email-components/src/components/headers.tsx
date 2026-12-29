import * as React from "react";
import { Column, Hr, Img, Link, Row, Section, Text } from "@react-email/components";
import type { EmailBrandTheme } from "@mailshot/shared";
import { innerRadius } from "./helpers.js";

export interface BrandHeaderProps {
  companyName?: string;
  logoUrl?: string;
  tagline?: string;
  align?: "left" | "center";
  linkLabel?: string;
  linkHref?: string;
  links?: Array<{ label: string; href: string }>;
}

export interface AnnouncementBarProps {
  eyebrow?: string;
  text: string;
  linkLabel?: string;
  linkHref?: string;
  tone?: "dark" | "accent" | "subtle";
}

export function createHeaderComponents(theme: EmailBrandTheme) {
  const renderBrandMark = (
    companyName: string | undefined,
    logoUrl: string | undefined,
    align: "left" | "center" = "left",
  ) => {
    const name = companyName || theme.companyName;
    const logo = logoUrl || theme.logoUrl;
    if (logo) {
      return (
        <Img
          src={logo}
          alt={name}
          height="28"
          style={{
            display: "block",
            maxHeight: "28px",
            width: "auto",
            margin: align === "center" ? "0 auto" : undefined,
          }}
        />
      );
    }
    return (
      <Text
        style={{
          margin: 0,
          fontSize: "17px",
          fontWeight: 700,
          letterSpacing: "-0.025em",
          color: theme.textColor,
          textAlign: align,
        }}
      >
        {name}
      </Text>
    );
  };

  const AnnouncementBar = ({ props }: { props: AnnouncementBarProps }) => {
    const tone = props.tone ?? "dark";
    const bg = tone === "dark" ? "#18181b" : tone === "accent" ? theme.accentColor : "#f4f4f5";
    const fg =
      tone === "dark" ? "#fafafa" : tone === "accent" ? theme.accentTextColor : theme.textColor;
    const linkColor = tone === "subtle" ? theme.accentColor : fg;
    const eyebrowBg = tone === "subtle" ? theme.surfaceColor : "rgba(255, 255, 255, 0.16)";

    return (
      <Section
        style={{
          backgroundColor: bg,
          border: tone === "subtle" ? `1px solid ${theme.borderColor}` : undefined,
          borderRadius: `${innerRadius(theme.borderRadius)}px`,
          padding: "10px 16px",
          marginTop: "0",
          marginBottom: "18px",
          textAlign: "center",
        }}
      >
        <Text
          style={{
            margin: 0,
            fontSize: "12px",
            lineHeight: "18px",
            color: fg,
          }}
        >
          {props.eyebrow ? (
            <span
              style={{
                display: "inline-block",
                backgroundColor: eyebrowBg,
                color: tone === "subtle" ? theme.textColor : fg,
                fontSize: "10px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                padding: "2px 7px",
                borderRadius: "4px",
                marginRight: "8px",
              }}
            >
              {props.eyebrow}
            </span>
          ) : null}
          {props.text}
          {props.linkLabel && props.linkHref ? (
            <>
              {"  "}
              <Link
                href={props.linkHref}
                style={{
                  color: linkColor,
                  fontWeight: 600,
                  textDecoration: "underline",
                }}
              >
                {props.linkLabel} →
              </Link>
            </>
          ) : null}
        </Text>
      </Section>
    );
  };

  return {
    BrandHeader: ({ props }: { props: BrandHeaderProps }) => {
      const align = props.align ?? "left";
      const navLinks =
        props.links && props.links.length > 0
          ? props.links
          : props.linkLabel && props.linkHref
            ? [{ label: props.linkLabel, href: props.linkHref }]
            : [];

      if (align === "center") {
        return (
          <Section
            style={{
              paddingBottom: "20px",
              borderBottom: `1px solid ${theme.borderColor}`,
              textAlign: "center",
            }}
          >
            {renderBrandMark(props.companyName, props.logoUrl, "center")}
            {props.tagline ? (
              <Text
                style={{
                  margin: "4px 0 0 0",
                  fontSize: "12px",
                  color: theme.mutedTextColor,
                  textAlign: "center",
                }}
              >
                {props.tagline}
              </Text>
            ) : null}
            {navLinks.length > 0 ? (
              <Text
                style={{
                  margin: "12px 0 0 0",
                  fontSize: "13px",
                  lineHeight: "20px",
                  textAlign: "center",
                }}
              >
                {navLinks.map((item, idx) => (
                  <React.Fragment key={`${item.label}-${idx}`}>
                    <Link
                      href={item.href}
                      style={{
                        color: theme.mutedTextColor,
                        textDecoration: "none",
                        marginLeft: idx > 0 ? "16px" : "0",
                        fontWeight: 500,
                      }}
                    >
                      {item.label}
                    </Link>
                  </React.Fragment>
                ))}
              </Text>
            ) : null}
          </Section>
        );
      }

      return (
        <Section style={{ paddingBottom: "20px", borderBottom: `1px solid ${theme.borderColor}` }}>
          <Row>
            <Column style={{ verticalAlign: "middle" }}>
              {renderBrandMark(props.companyName, props.logoUrl, "left")}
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
            {navLinks.length > 0 ? (
              <Column align="right" style={{ verticalAlign: "middle" }}>
                <Text style={{ margin: 0, fontSize: "13px", textAlign: "right" }}>
                  {navLinks.map((item, idx) => (
                    <Link
                      key={`${item.label}-${idx}`}
                      href={item.href}
                      style={{
                        color: theme.mutedTextColor,
                        textDecoration: "none",
                        marginLeft: idx > 0 ? "16px" : "0",
                        fontWeight: 500,
                      }}
                    >
                      {item.label}
                    </Link>
                  ))}
                </Text>
              </Column>
            ) : null}
          </Row>
        </Section>
      );
    },

    HeaderWithNav: ({
      props,
    }: {
      props: {
        companyName?: string;
        logoUrl?: string;
        links: Array<{ label: string; href: string }>;
      };
    }) => (
      <Section style={{ paddingBottom: "18px", borderBottom: `1px solid ${theme.borderColor}` }}>
        <Row>
          <Column style={{ width: "38%", verticalAlign: "middle" }}>
            {renderBrandMark(props.companyName, props.logoUrl, "left")}
          </Column>
          <Column align="right" style={{ width: "62%", verticalAlign: "middle" }}>
            <Text style={{ margin: 0, fontSize: "13px", lineHeight: "20px", textAlign: "right" }}>
              {props.links.map((item, idx) => (
                <Link
                  key={`${item.label}-${idx}`}
                  href={item.href}
                  style={{
                    color: theme.textColor,
                    textDecoration: "none",
                    fontWeight: 500,
                    marginLeft: idx > 0 ? "18px" : "0",
                  }}
                >
                  {item.label}
                </Link>
              ))}
            </Text>
          </Column>
        </Row>
      </Section>
    ),

    HeaderWithBadge: ({
      props,
    }: {
      props: {
        companyName?: string;
        logoUrl?: string;
        badge: string;
        badgeTone?: "neutral" | "accent" | "subtle";
      };
    }) => {
      const tone = props.badgeTone ?? "subtle";
      const bg = tone === "accent" ? theme.accentColor : tone === "neutral" ? "#18181b" : "#f4f4f5";
      const fg =
        tone === "accent"
          ? theme.accentTextColor
          : tone === "neutral"
            ? "#ffffff"
            : theme.mutedTextColor;

      return (
        <Section style={{ paddingBottom: "18px", borderBottom: `1px solid ${theme.borderColor}` }}>
          <Row>
            <Column style={{ verticalAlign: "middle" }}>
              {renderBrandMark(props.companyName, props.logoUrl, "left")}
            </Column>
            <Column align="right" style={{ verticalAlign: "middle" }}>
              <Text style={{ margin: 0, textAlign: "right" }}>
                <span
                  style={{
                    display: "inline-block",
                    backgroundColor: bg,
                    color: fg,
                    border: tone === "subtle" ? `1px solid ${theme.borderColor}` : undefined,
                    borderRadius: "999px",
                    fontSize: "11px",
                    fontWeight: 600,
                    letterSpacing: "0.03em",
                    padding: "4px 10px",
                  }}
                >
                  {props.badge}
                </span>
              </Text>
            </Column>
          </Row>
        </Section>
      );
    },

    HeaderMinimal: ({
      props,
    }: {
      props: {
        companyName?: string;
        align?: "left" | "center";
        showRule?: boolean;
      };
    }) => {
      const name = props.companyName || theme.companyName;
      const align = props.align ?? "left";
      const showRule = props.showRule ?? true;
      return (
        <Section style={{ paddingBottom: showRule ? "0" : "12px", textAlign: align }}>
          <Text
            style={{
              margin: 0,
              fontSize: "13px",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: theme.textColor,
              textAlign: align,
            }}
          >
            {name}
          </Text>
          {showRule ? (
            <Hr style={{ borderColor: theme.borderColor, margin: "14px 0 0 0" }} />
          ) : null}
        </Section>
      );
    },

    AnnouncementBar,

    // Backward-compatible alias
    AnnouncementBanner: ({ props }: { props: AnnouncementBarProps }) => (
      <AnnouncementBar props={{ ...props, tone: props.tone ?? "subtle" }} />
    ),
  };
}
