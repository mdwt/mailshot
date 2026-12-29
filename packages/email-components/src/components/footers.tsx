import * as React from "react";
import { Column, Hr, Link, Row, Section, Text } from "@react-email/components";
import type { EmailBrandTheme } from "@mailshot/shared";

export interface ComplianceFooterProps {
  companyName?: string;
  physicalAddress?: string;
  unsubscribeLabel?: string;
  unsubscribeUrl?: string;
  note?: string;
  links?: Array<{ label: string; href: string }>;
  align?: "left" | "center";
}

export function createFooterComponents(theme: EmailBrandTheme) {
  const ComplianceFooter = ({ props }: { props: ComplianceFooterProps }) => {
    const company = props.companyName || theme.companyName;
    const address = props.physicalAddress ?? theme.physicalAddress;
    const links = props.links ?? theme.footerLinks ?? [];
    const unsubUrl = props.unsubscribeUrl ?? "{{ unsubscribeUrl }}";
    const unsubLabel = props.unsubscribeLabel ?? "Unsubscribe";
    const align = props.align ?? "left";

    return (
      <Section style={{ marginTop: "28px", textAlign: align }}>
        <Hr style={{ borderColor: theme.borderColor, margin: "0 0 20px 0" }} />
        {props.note ? (
          <Text
            style={{
              margin: "0 0 10px 0",
              fontSize: "12px",
              lineHeight: "18px",
              color: theme.mutedTextColor,
              textAlign: align,
            }}
          >
            {props.note}
          </Text>
        ) : null}
        <Text
          style={{
            margin: "0 0 8px 0",
            fontSize: "12px",
            lineHeight: "18px",
            color: theme.mutedTextColor,
            textAlign: align,
          }}
        >
          © {"{{ currentYear }}"} {company}
          {address ? `, ${address}` : ""}
        </Text>
        <Text
          style={{
            margin: 0,
            fontSize: "12px",
            lineHeight: "18px",
            color: theme.mutedTextColor,
            textAlign: align,
          }}
        >
          {links.map((l, idx) => (
            <Link
              key={`${l.label}-${idx}`}
              href={l.href}
              style={{
                color: theme.mutedTextColor,
                textDecoration: "underline",
                marginRight: "14px",
              }}
            >
              {l.label}
            </Link>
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
  };

  return {
    ComplianceFooter,
    // Backward-compatible alias
    EmailFooter: ComplianceFooter,

    FooterMultiColumn: ({
      props,
    }: {
      props: {
        companyName?: string;
        bio?: string;
        column1Title?: string;
        column1Links?: Array<{ label: string; href: string }>;
        column2Title?: string;
        column2Links?: Array<{ label: string; href: string }>;
        physicalAddress?: string;
        unsubscribeLabel?: string;
        unsubscribeUrl?: string;
      };
    }) => {
      const company = props.companyName || theme.companyName;
      const address = props.physicalAddress ?? theme.physicalAddress;
      const unsubUrl = props.unsubscribeUrl ?? "{{ unsubscribeUrl }}";
      const unsubLabel = props.unsubscribeLabel ?? "Unsubscribe";
      const col1Links = props.column1Links ?? theme.footerLinks ?? [];
      const col2Links = props.column2Links ?? [];

      return (
        <Section style={{ marginTop: "28px" }}>
          <Hr style={{ borderColor: theme.borderColor, margin: "0 0 22px 0" }} />
          <Row>
            <Column style={{ width: "44%", verticalAlign: "top", paddingRight: "16px" }}>
              <Text
                style={{
                  margin: "0 0 6px 0",
                  fontSize: "14px",
                  fontWeight: 700,
                  color: theme.textColor,
                }}
              >
                {company}
              </Text>
              {props.bio ? (
                <Text
                  style={{
                    margin: 0,
                    fontSize: "12px",
                    lineHeight: "18px",
                    color: theme.mutedTextColor,
                  }}
                >
                  {props.bio}
                </Text>
              ) : null}
            </Column>
            <Column style={{ width: "28%", verticalAlign: "top", paddingRight: "12px" }}>
              {props.column1Title ? (
                <Text
                  style={{
                    margin: "0 0 8px 0",
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: theme.textColor,
                  }}
                >
                  {props.column1Title}
                </Text>
              ) : null}
              {col1Links.map((item, idx) => (
                <Text
                  key={`${item.label}-${idx}`}
                  style={{ margin: "0 0 6px 0", fontSize: "12px" }}
                >
                  <Link
                    href={item.href}
                    style={{ color: theme.mutedTextColor, textDecoration: "none" }}
                  >
                    {item.label}
                  </Link>
                </Text>
              ))}
            </Column>
            <Column style={{ width: "28%", verticalAlign: "top" }}>
              {props.column2Title ? (
                <Text
                  style={{
                    margin: "0 0 8px 0",
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: theme.textColor,
                  }}
                >
                  {props.column2Title}
                </Text>
              ) : null}
              {col2Links.map((item, idx) => (
                <Text
                  key={`${item.label}-${idx}`}
                  style={{ margin: "0 0 6px 0", fontSize: "12px" }}
                >
                  <Link
                    href={item.href}
                    style={{ color: theme.mutedTextColor, textDecoration: "none" }}
                  >
                    {item.label}
                  </Link>
                </Text>
              ))}
            </Column>
          </Row>
          <Hr style={{ borderColor: theme.borderColor, margin: "16px 0 14px 0" }} />
          <Row>
            <Column style={{ verticalAlign: "middle" }}>
              <Text style={{ margin: 0, fontSize: "11px", color: theme.mutedTextColor }}>
                © {"{{ currentYear }}"} {company}
                {address ? `, ${address}` : ""}
              </Text>
            </Column>
            <Column align="right" style={{ verticalAlign: "middle" }}>
              <Text style={{ margin: 0, fontSize: "11px", textAlign: "right" }}>
                <Link
                  href={unsubUrl}
                  style={{ color: theme.mutedTextColor, textDecoration: "underline" }}
                >
                  {unsubLabel}
                </Link>
              </Text>
            </Column>
          </Row>
        </Section>
      );
    },

    FooterSocial: ({
      props,
    }: {
      props: {
        companyName?: string;
        socials: Array<{ platform: string; href: string }>;
        physicalAddress?: string;
        note?: string;
        unsubscribeLabel?: string;
        unsubscribeUrl?: string;
      };
    }) => {
      const company = props.companyName || theme.companyName;
      const address = props.physicalAddress ?? theme.physicalAddress;
      const unsubUrl = props.unsubscribeUrl ?? "{{ unsubscribeUrl }}";
      const unsubLabel = props.unsubscribeLabel ?? "Unsubscribe";

      return (
        <Section style={{ marginTop: "28px", textAlign: "center" }}>
          <Hr style={{ borderColor: theme.borderColor, margin: "0 0 20px 0" }} />
          <Text style={{ margin: "0 0 14px 0", fontSize: "12px", textAlign: "center" }}>
            {props.socials.map((s, idx) => (
              <Link
                key={`${s.platform}-${idx}`}
                href={s.href}
                style={{
                  display: "inline-block",
                  backgroundColor: "#f4f4f5",
                  border: `1px solid ${theme.borderColor}`,
                  borderRadius: "999px",
                  color: theme.textColor,
                  fontWeight: 600,
                  fontSize: "11px",
                  textDecoration: "none",
                  padding: "4px 11px",
                  marginLeft: idx > 0 ? "6px" : "0",
                  marginRight: "2px",
                }}
              >
                {s.platform}
              </Link>
            ))}
          </Text>
          {props.note ? (
            <Text
              style={{
                margin: "0 0 8px 0",
                fontSize: "12px",
                lineHeight: "18px",
                color: theme.mutedTextColor,
                textAlign: "center",
              }}
            >
              {props.note}
            </Text>
          ) : null}
          <Text
            style={{
              margin: "0 0 6px 0",
              fontSize: "12px",
              color: theme.mutedTextColor,
              textAlign: "center",
            }}
          >
            © {"{{ currentYear }}"} {company}
            {address ? `, ${address}` : ""}
          </Text>
          <Text style={{ margin: 0, fontSize: "12px", textAlign: "center" }}>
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

    FooterMinimal: ({
      props,
    }: {
      props: {
        companyName?: string;
        note?: string;
        physicalAddress?: string;
        unsubscribeLabel?: string;
        unsubscribeUrl?: string;
      };
    }) => {
      const company = props.companyName || theme.companyName;
      const address = props.physicalAddress ?? theme.physicalAddress;
      const unsubUrl = props.unsubscribeUrl ?? "{{ unsubscribeUrl }}";
      const unsubLabel = props.unsubscribeLabel ?? "Unsubscribe";

      return (
        <Section style={{ marginTop: "28px" }}>
          <Hr style={{ borderColor: theme.borderColor, margin: "0 0 16px 0" }} />
          {props.note ? (
            <Text
              style={{
                margin: "0 0 6px 0",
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
            {company}
            {address ? `, ${address}` : ""}
          </Text>
          <Text style={{ margin: 0, fontSize: "12px" }}>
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

    FooterNewsletter: ({
      props,
    }: {
      props: {
        companyName?: string;
        viewInBrowserUrl?: string;
        forwardUrl?: string;
        preferencesUrl?: string;
        physicalAddress?: string;
        note?: string;
        unsubscribeLabel?: string;
        unsubscribeUrl?: string;
      };
    }) => {
      const company = props.companyName || theme.companyName;
      const address = props.physicalAddress ?? theme.physicalAddress;
      const unsubUrl = props.unsubscribeUrl ?? "{{ unsubscribeUrl }}";
      const unsubLabel = props.unsubscribeLabel ?? "Unsubscribe";

      const actionLinks = [
        props.viewInBrowserUrl ? { label: "View in browser", href: props.viewInBrowserUrl } : null,
        props.forwardUrl ? { label: "Forward to a friend", href: props.forwardUrl } : null,
        props.preferencesUrl ? { label: "Manage preferences", href: props.preferencesUrl } : null,
      ].filter((item): item is { label: string; href: string } => item !== null);

      return (
        <Section style={{ marginTop: "28px", textAlign: "center" }}>
          <Hr style={{ borderColor: theme.borderColor, margin: "0 0 20px 0" }} />
          {actionLinks.length > 0 ? (
            <Text style={{ margin: "0 0 12px 0", fontSize: "12px", textAlign: "center" }}>
              {actionLinks.map((item, idx) => (
                <Link
                  key={item.label}
                  href={item.href}
                  style={{
                    color: theme.textColor,
                    fontWeight: 500,
                    textDecoration: "underline",
                    marginLeft: idx > 0 ? "16px" : "0",
                  }}
                >
                  {item.label}
                </Link>
              ))}
            </Text>
          ) : null}
          {props.note ? (
            <Text
              style={{
                margin: "0 0 8px 0",
                fontSize: "12px",
                lineHeight: "18px",
                color: theme.mutedTextColor,
                textAlign: "center",
              }}
            >
              {props.note}
            </Text>
          ) : null}
          <Text
            style={{
              margin: "0 0 6px 0",
              fontSize: "12px",
              color: theme.mutedTextColor,
              textAlign: "center",
            }}
          >
            © {"{{ currentYear }}"} {company}
            {address ? `, ${address}` : ""}
          </Text>
          <Text style={{ margin: 0, fontSize: "12px", textAlign: "center" }}>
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
