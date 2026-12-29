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
import { buttonStyle, clampRadius, innerRadius } from "./helpers.js";

export interface HeroSectionProps {
  eyebrow?: string;
  headline: string;
  subheadline?: string;
  body?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  imageUrl?: string;
  imageAlt?: string;
  align?: "left" | "center";
}

export function createHeroComponents(theme: EmailBrandTheme) {
  const HeroSection = ({ props }: { props: HeroSectionProps }) => {
    const align = props.align ?? "left";
    const lead = props.subheadline ?? props.body ?? "";

    return (
      <Section style={{ paddingTop: "24px", paddingBottom: "18px", textAlign: align }}>
        {props.eyebrow ? (
          <Text
            style={{
              margin: "0 0 8px 0",
              fontSize: "11px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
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
            fontSize: "28px",
            lineHeight: "36px",
            fontWeight: 700,
            letterSpacing: "-0.025em",
            color: theme.textColor,
          }}
        >
          {props.headline}
        </Heading>
        {lead ? (
          <Text
            style={{
              margin: "0 0 22px 0",
              fontSize: "15px",
              lineHeight: "24px",
              color: theme.mutedTextColor,
            }}
          >
            {lead}
          </Text>
        ) : null}
        {props.ctaLabel && props.ctaHref ? (
          <Section style={{ marginBottom: props.imageUrl ? "24px" : "4px", textAlign: align }}>
            <Button href={props.ctaHref} style={buttonStyle(theme, "primary")}>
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
            width="536"
            style={{
              display: "block",
              width: "100%",
              maxWidth: "536px",
              height: "auto",
              borderRadius: `${theme.borderRadius}px`,
              border: `1px solid ${theme.borderColor}`,
              margin: align === "center" ? "0 auto" : undefined,
            }}
          />
        ) : null}
      </Section>
    );
  };

  return {
    HeroSection,
    // Backward-compatible alias
    Hero: HeroSection,

    HeroBackground: ({
      props,
    }: {
      props: {
        eyebrow?: string;
        headline: string;
        body: string;
        ctaLabel?: string;
        ctaHref?: string;
        backgroundColor?: string;
        backgroundImage?: string;
        textColor?: string;
        align?: "left" | "center";
      };
    }) => {
      const bg = props.backgroundColor ?? "#18181b";
      const fg = props.textColor ?? "#ffffff";
      const align = props.align ?? "left";
      const isLightText =
        fg.toLowerCase() === "#ffffff" ||
        fg.toLowerCase() === "#fff" ||
        fg.toLowerCase() === "#fafafa" ||
        fg.toLowerCase() === "#f4f4f5";

      return (
        <Section
          style={{
            backgroundColor: bg,
            backgroundImage: props.backgroundImage
              ? `linear-gradient(rgba(9, 9, 11, 0.56), rgba(9, 9, 11, 0.72)), url(${props.backgroundImage})`
              : undefined,
            backgroundSize: props.backgroundImage ? "cover" : undefined,
            backgroundPosition: props.backgroundImage ? "center" : undefined,
            borderRadius: `${clampRadius(theme.borderRadius, 14)}px`,
            padding: "36px 28px",
            marginTop: "16px",
            marginBottom: "22px",
            textAlign: align,
          }}
        >
          {props.eyebrow ? (
            <Text
              style={{
                margin: "0 0 10px 0",
                fontSize: "11px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.1em",
                color: isLightText ? "#d4d4d8" : theme.accentColor,
              }}
            >
              {props.eyebrow}
            </Text>
          ) : null}
          <Heading
            as="h1"
            style={{
              margin: "0 0 12px 0",
              fontSize: "28px",
              lineHeight: "36px",
              fontWeight: 700,
              letterSpacing: "-0.025em",
              color: fg,
            }}
          >
            {props.headline}
          </Heading>
          <Text
            style={{
              margin: props.ctaLabel && props.ctaHref ? "0 0 22px 0" : "0",
              fontSize: "15px",
              lineHeight: "24px",
              color: isLightText ? "#e4e4e7" : theme.mutedTextColor,
            }}
          >
            {props.body}
          </Text>
          {props.ctaLabel && props.ctaHref ? (
            <Button
              href={props.ctaHref}
              style={buttonStyle(theme, isLightText ? "inverted" : "primary")}
            >
              {props.ctaLabel}
            </Button>
          ) : null}
        </Section>
      );
    },

    HeroSplit: ({
      props,
    }: {
      props: {
        eyebrow?: string;
        headline: string;
        body: string;
        ctaLabel?: string;
        ctaHref?: string;
        imageUrl: string;
        imageAlt: string;
        imagePosition?: "left" | "right";
      };
    }) => {
      const imageLeft = props.imagePosition === "left";

      const copyCol = (
        <Column
          style={{
            width: "54%",
            verticalAlign: "middle",
            paddingRight: imageLeft ? "0" : "20px",
            paddingLeft: imageLeft ? "20px" : "0",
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
                color: theme.accentColor,
              }}
            >
              {props.eyebrow}
            </Text>
          ) : null}
          <Heading
            as="h1"
            style={{
              margin: "0 0 10px 0",
              fontSize: "24px",
              lineHeight: "31px",
              fontWeight: 700,
              letterSpacing: "-0.025em",
              color: theme.textColor,
            }}
          >
            {props.headline}
          </Heading>
          <Text
            style={{
              margin: props.ctaLabel && props.ctaHref ? "0 0 18px 0" : "0",
              fontSize: "14px",
              lineHeight: "22px",
              color: theme.mutedTextColor,
            }}
          >
            {props.body}
          </Text>
          {props.ctaLabel && props.ctaHref ? (
            <Button href={props.ctaHref} style={buttonStyle(theme, "primary")}>
              {props.ctaLabel}
            </Button>
          ) : null}
        </Column>
      );

      const imageCol = (
        <Column style={{ width: "46%", verticalAlign: "middle" }}>
          <Img
            src={props.imageUrl}
            alt={props.imageAlt}
            width="240"
            style={{
              display: "block",
              width: "100%",
              height: "auto",
              borderRadius: `${theme.borderRadius}px`,
              border: `1px solid ${theme.borderColor}`,
            }}
          />
        </Column>
      );

      return (
        <Section style={{ paddingTop: "24px", paddingBottom: "24px" }}>
          <Row>
            {imageLeft ? imageCol : copyCol}
            {imageLeft ? copyCol : imageCol}
          </Row>
        </Section>
      );
    },

    HeroImageBanner: ({
      props,
    }: {
      props: {
        imageUrl: string;
        imageAlt: string;
        caption?: string;
        ctaLabel?: string;
        ctaHref?: string;
      };
    }) => (
      <Section style={{ marginTop: "16px", marginBottom: "22px" }}>
        <Img
          src={props.imageUrl}
          alt={props.imageAlt}
          width="536"
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            borderRadius:
              props.caption || (props.ctaLabel && props.ctaHref)
                ? `${theme.borderRadius}px ${theme.borderRadius}px 0 0`
                : `${theme.borderRadius}px`,
          }}
        />
        {props.caption || (props.ctaLabel && props.ctaHref) ? (
          <Section
            style={{
              backgroundColor: "#fafaf9",
              borderLeft: `1px solid ${theme.borderColor}`,
              borderRight: `1px solid ${theme.borderColor}`,
              borderBottom: `1px solid ${theme.borderColor}`,
              borderRadius: `0 0 ${innerRadius(theme.borderRadius)}px ${innerRadius(theme.borderRadius)}px`,
              padding: "12px 16px",
            }}
          >
            <Row>
              <Column style={{ verticalAlign: "middle" }}>
                {props.caption ? (
                  <Text
                    style={{
                      margin: 0,
                      fontSize: "13px",
                      lineHeight: "20px",
                      color: theme.mutedTextColor,
                    }}
                  >
                    {props.caption}
                  </Text>
                ) : null}
              </Column>
              {props.ctaLabel && props.ctaHref ? (
                <Column align="right" style={{ verticalAlign: "middle", width: "36%" }}>
                  <Link
                    href={props.ctaHref}
                    style={{
                      fontSize: "13px",
                      fontWeight: 600,
                      color: theme.accentColor,
                      textDecoration: "none",
                    }}
                  >
                    {props.ctaLabel} →
                  </Link>
                </Column>
              ) : null}
            </Row>
          </Section>
        ) : null}
      </Section>
    ),

    NewsletterMasthead: ({
      props,
    }: {
      props: {
        publicationTitle: string;
        issueNumber?: string;
        publishDate?: string;
        subtitle?: string;
        authorLine?: string;
      };
    }) => (
      <Section
        style={{
          paddingTop: "22px",
          paddingBottom: "20px",
          borderBottom: `2px solid ${theme.textColor}`,
        }}
      >
        {props.issueNumber || props.publishDate ? (
          <Row style={{ marginBottom: "10px" }}>
            <Column>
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
                {props.issueNumber ?? ""}
              </Text>
            </Column>
            <Column align="right">
              <Text
                style={{
                  margin: 0,
                  fontSize: "11px",
                  fontWeight: 500,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  color: theme.mutedTextColor,
                  textAlign: "right",
                }}
              >
                {props.publishDate ?? ""}
              </Text>
            </Column>
          </Row>
        ) : null}
        <Heading
          as="h1"
          style={{
            margin: "0 0 8px 0",
            fontSize: "30px",
            lineHeight: "36px",
            fontWeight: 800,
            letterSpacing: "-0.03em",
            color: theme.textColor,
          }}
        >
          {props.publicationTitle}
        </Heading>
        {props.subtitle ? (
          <Text
            style={{
              margin: props.authorLine ? "0 0 10px 0" : "0",
              fontSize: "15px",
              lineHeight: "23px",
              color: theme.mutedTextColor,
            }}
          >
            {props.subtitle}
          </Text>
        ) : null}
        {props.authorLine ? (
          <Text
            style={{
              margin: 0,
              fontSize: "12px",
              fontWeight: 500,
              color: theme.mutedTextColor,
            }}
          >
            {props.authorLine}
          </Text>
        ) : null}
      </Section>
    ),

    HeroMinimal: ({
      props,
    }: {
      props: {
        eyebrow?: string;
        headline: string;
        body?: string;
        showAccentRule?: boolean;
      };
    }) => (
      <Section style={{ paddingTop: "24px", paddingBottom: "14px" }}>
        {props.showAccentRule !== false ? (
          <Hr
            style={{
              border: "none",
              borderTop: `3px solid ${theme.accentColor}`,
              width: "40px",
              margin: "0 0 16px 0",
            }}
          />
        ) : null}
        {props.eyebrow ? (
          <Text
            style={{
              margin: "0 0 8px 0",
              fontSize: "11px",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: theme.mutedTextColor,
            }}
          >
            {props.eyebrow}
          </Text>
        ) : null}
        <Heading
          as="h1"
          style={{
            margin: props.body ? "0 0 12px 0" : "0",
            fontSize: "28px",
            lineHeight: "36px",
            fontWeight: 700,
            letterSpacing: "-0.025em",
            color: theme.textColor,
          }}
        >
          {props.headline}
        </Heading>
        {props.body ? (
          <Text
            style={{
              margin: 0,
              fontSize: "15px",
              lineHeight: "25px",
              color: theme.mutedTextColor,
            }}
          >
            {props.body}
          </Text>
        ) : null}
      </Section>
    ),
  };
}
