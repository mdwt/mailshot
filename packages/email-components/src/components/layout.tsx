import * as React from "react";
import { Column, Hr, Row, Section, Text } from "@react-email/components";
import type { EmailBrandTheme } from "@mailshot/shared";
import { clampRadius } from "./helpers.js";

const PADDING_MAP = {
  none: "0",
  sm: "14px 16px",
  md: "22px 24px",
  lg: "32px 28px",
} as const;

const SPACER_SIZES = {
  xs: 8,
  sm: 16,
  md: 24,
  lg: 36,
  xl: 48,
} as const;

export function createLayoutComponents(theme: EmailBrandTheme) {
  return {
    SectionWrapper: ({
      props,
      children,
    }: {
      props: {
        surface?: "page" | "surface" | "sunken" | "dark" | "accent";
        backgroundColor?: string;
        backgroundImage?: string;
        padding?: "none" | "sm" | "md" | "lg";
        rounded?: boolean;
        border?: boolean;
      };
      children?: React.ReactNode;
    }) => {
      const surface = props.surface ?? "surface";
      const defaultBg =
        surface === "page"
          ? theme.backgroundColor
          : surface === "sunken"
            ? "#fafaf9"
            : surface === "dark"
              ? "#18181b"
              : surface === "accent"
                ? theme.accentColor
                : theme.surfaceColor;

      const bg = props.backgroundColor ?? defaultBg;
      const fg =
        surface === "dark"
          ? "#ffffff"
          : surface === "accent"
            ? theme.accentTextColor
            : theme.textColor;

      return (
        <Section
          style={{
            backgroundColor: bg,
            backgroundImage: props.backgroundImage ? `url(${props.backgroundImage})` : undefined,
            backgroundSize: props.backgroundImage ? "cover" : undefined,
            backgroundPosition: props.backgroundImage ? "center" : undefined,
            color: fg,
            padding: PADDING_MAP[props.padding ?? "md"],
            borderRadius: props.rounded ? `${clampRadius(theme.borderRadius, 12)}px` : undefined,
            border: props.border ? `1px solid ${theme.borderColor}` : undefined,
            marginTop: "14px",
            marginBottom: "14px",
          }}
        >
          {children}
        </Section>
      );
    },

    DividerBlock: ({
      props,
    }: {
      props: {
        variant?: "hairline" | "labeled" | "accent";
        label?: string;
      };
    }) => {
      const variant = props.variant ?? "hairline";

      if (variant === "accent") {
        return (
          <Section style={{ marginTop: "20px", marginBottom: "20px" }}>
            <Hr
              style={{
                border: "none",
                borderTop: `2px solid ${theme.accentColor}`,
                margin: 0,
              }}
            />
          </Section>
        );
      }

      if (variant === "labeled" && props.label) {
        return (
          <Section style={{ marginTop: "22px", marginBottom: "22px" }}>
            <Row>
              <Column style={{ width: "36%", verticalAlign: "middle" }}>
                <Hr style={{ borderColor: theme.borderColor, margin: 0 }} />
              </Column>
              <Column style={{ width: "28%", verticalAlign: "middle", textAlign: "center" }}>
                <Text
                  style={{
                    margin: 0,
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    color: theme.mutedTextColor,
                    textAlign: "center",
                    padding: "0 8px",
                  }}
                >
                  {props.label}
                </Text>
              </Column>
              <Column style={{ width: "36%", verticalAlign: "middle" }}>
                <Hr style={{ borderColor: theme.borderColor, margin: 0 }} />
              </Column>
            </Row>
          </Section>
        );
      }

      return (
        <Section style={{ marginTop: "18px", marginBottom: "18px" }}>
          <Hr style={{ borderColor: theme.borderColor, margin: 0 }} />
        </Section>
      );
    },

    SpacerBlock: ({
      props,
    }: {
      props: {
        size?: "xs" | "sm" | "md" | "lg" | "xl";
        height?: number;
      };
    }) => {
      const px =
        typeof props.height === "number"
          ? Math.max(4, Math.min(96, props.height))
          : SPACER_SIZES[props.size ?? "md"];
      return (
        <Section style={{ height: `${px}px`, lineHeight: `${px}px`, fontSize: "1px" }}>
          &nbsp;
        </Section>
      );
    },

    // Backward-compatible alias
    Spacer: ({ props }: { props: { height: number } }) => {
      const px = Math.max(4, Math.min(96, props.height));
      return (
        <Section style={{ height: `${px}px`, lineHeight: `${px}px`, fontSize: "1px" }}>
          &nbsp;
        </Section>
      );
    },
  };
}
