import * as React from "react";
import { Button, Column, Heading, Img, Link, Row, Section, Text } from "@react-email/components";
import type { EmailBrandTheme } from "@mailshot/shared";
import { buttonStyle, chunkArray, clampRadius, innerRadius } from "./helpers.js";

export function createMediaComponents(theme: EmailBrandTheme) {
  return {
    VideoEmbed: ({
      props,
    }: {
      props: {
        thumbnailUrl: string;
        thumbnailAlt: string;
        videoUrl: string;
        title?: string;
        description?: string;
        duration?: string;
        ctaLabel?: string;
      };
    }) => (
      <Section
        style={{
          marginTop: "20px",
          marginBottom: "20px",
          border: `1px solid ${theme.borderColor}`,
          borderRadius: `${clampRadius(theme.borderRadius, 12)}px`,
          overflow: "hidden",
          backgroundColor: theme.surfaceColor,
        }}
      >
        <Link href={props.videoUrl} style={{ textDecoration: "none", display: "block" }}>
          <Img
            src={props.thumbnailUrl}
            alt={props.thumbnailAlt}
            width="536"
            style={{
              display: "block",
              width: "100%",
              height: "auto",
            }}
          />
          <Section
            style={{
              backgroundColor: "#18181b",
              padding: "11px 16px",
            }}
          >
            <Row>
              <Column style={{ verticalAlign: "middle" }}>
                <Text
                  style={{
                    margin: 0,
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#ffffff",
                  }}
                >
                  <span
                    style={{
                      display: "inline-block",
                      backgroundColor:
                        theme.accentColor === "#18181b" ? "#ffffff" : theme.accentColor,
                      color: theme.accentColor === "#18181b" ? "#18181b" : theme.accentTextColor,
                      borderRadius: "999px",
                      padding: "2px 8px",
                      fontSize: "10px",
                      fontWeight: 700,
                      marginRight: "10px",
                    }}
                  >
                    ▶ PLAY
                  </span>
                  {props.ctaLabel ?? "Watch video"}
                </Text>
              </Column>
              {props.duration ? (
                <Column align="right" style={{ verticalAlign: "middle", width: "30%" }}>
                  <Text
                    style={{
                      margin: 0,
                      fontSize: "11px",
                      fontWeight: 600,
                      color: "#d4d4d8",
                      textAlign: "right",
                    }}
                  >
                    {props.duration}
                  </Text>
                </Column>
              ) : null}
            </Row>
          </Section>
        </Link>
        {props.title || props.description ? (
          <Section style={{ padding: "14px 16px" }}>
            {props.title ? (
              <Text
                style={{
                  margin: props.description ? "0 0 4px 0" : "0",
                  fontSize: "15px",
                  fontWeight: 600,
                  color: theme.textColor,
                }}
              >
                <Link
                  href={props.videoUrl}
                  style={{ color: theme.textColor, textDecoration: "none" }}
                >
                  {props.title}
                </Link>
              </Text>
            ) : null}
            {props.description ? (
              <Text
                style={{
                  margin: 0,
                  fontSize: "13px",
                  lineHeight: "20px",
                  color: theme.mutedTextColor,
                }}
              >
                {props.description}
              </Text>
            ) : null}
          </Section>
        ) : null}
      </Section>
    ),

    ImageWithCaption: ({
      props,
    }: {
      props: {
        imageUrl: string;
        imageAlt: string;
        eyebrow?: string;
        caption?: string;
        attribution?: string;
        href?: string;
      };
    }) => {
      const imgEl = (
        <Img
          src={props.imageUrl}
          alt={props.imageAlt}
          width="536"
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            borderRadius: `${theme.borderRadius}px`,
            border: `1px solid ${theme.borderColor}`,
          }}
        />
      );

      return (
        <Section style={{ marginTop: "20px", marginBottom: "20px" }}>
          {props.eyebrow ? (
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
              {props.eyebrow}
            </Text>
          ) : null}
          {props.href ? (
            <Link href={props.href} style={{ display: "block", textDecoration: "none" }}>
              {imgEl}
            </Link>
          ) : (
            imgEl
          )}
          {props.caption || props.attribution ? (
            <Text
              style={{
                margin: "8px 0 0 0",
                fontSize: "12px",
                lineHeight: "18px",
                color: theme.mutedTextColor,
              }}
            >
              {props.caption}
              {props.attribution ? (
                <span style={{ color: "#71717a" }}>
                  {props.caption ? " — " : ""}
                  {props.attribution}
                </span>
              ) : null}
            </Text>
          ) : null}
        </Section>
      );
    },

    ImageGallery: ({
      props,
    }: {
      props: {
        heading?: string;
        columns?: "2" | "3";
        layout?: "grid" | "masonry-pair";
        items: Array<{
          imageUrl: string;
          imageAlt: string;
          title?: string;
          caption?: string;
          href?: string;
        }>;
      };
    }) => {
      const renderTile = (
        item: {
          imageUrl: string;
          imageAlt: string;
          title?: string;
          caption?: string;
          href?: string;
        },
        imgWidth: string,
      ) => {
        const img = (
          <Img
            src={item.imageUrl}
            alt={item.imageAlt}
            width={imgWidth}
            style={{
              display: "block",
              width: "100%",
              height: "auto",
              borderRadius: `${innerRadius(theme.borderRadius)}px`,
              border: `1px solid ${theme.borderColor}`,
            }}
          />
        );
        return (
          <>
            {item.href ? (
              <Link href={item.href} style={{ display: "block", textDecoration: "none" }}>
                {img}
              </Link>
            ) : (
              img
            )}
            {item.title ? (
              <Text
                style={{
                  margin: "8px 0 2px 0",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: theme.textColor,
                }}
              >
                {item.href ? (
                  <Link href={item.href} style={{ color: theme.textColor, textDecoration: "none" }}>
                    {item.title}
                  </Link>
                ) : (
                  item.title
                )}
              </Text>
            ) : null}
            {item.caption ? (
              <Text
                style={{
                  margin: 0,
                  fontSize: "12px",
                  lineHeight: "17px",
                  color: theme.mutedTextColor,
                }}
              >
                {item.caption}
              </Text>
            ) : null}
          </>
        );
      };

      const isMasonryPair = props.layout === "masonry-pair" && props.items.length >= 3;

      if (isMasonryPair) {
        const [lead, ...rest] = props.items;
        const pairRows = chunkArray(rest, 2);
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
            {lead ? (
              <Section style={{ marginBottom: "12px" }}>{renderTile(lead, "536")}</Section>
            ) : null}
            {pairRows.map((rowItems, rowIdx) => (
              <Row
                key={rowIdx}
                style={{ marginBottom: rowIdx < pairRows.length - 1 ? "12px" : "0" }}
              >
                {rowItems.map((item, colIdx) => (
                  <Column
                    key={`${item.imageAlt}-${colIdx}`}
                    style={{
                      width: "50%",
                      verticalAlign: "top",
                      paddingRight: colIdx === 0 ? "6px" : "0",
                      paddingLeft: colIdx === 1 ? "6px" : "0",
                    }}
                  >
                    {renderTile(item, "260")}
                  </Column>
                ))}
              </Row>
            ))}
          </Section>
        );
      }

      const cols = props.columns === "3" ? 3 : 2;
      const rows = chunkArray(props.items, cols);
      const colWidth = cols === 3 ? "33.33%" : "50%";
      const imgWidth = cols === 3 ? "170" : "260";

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
            <Row key={rowIdx} style={{ marginBottom: rowIdx < rows.length - 1 ? "14px" : "0" }}>
              {rowItems.map((item, colIdx) => (
                <Column
                  key={`${item.imageAlt}-${colIdx}`}
                  style={{
                    width: colWidth,
                    verticalAlign: "top",
                    paddingRight: colIdx < cols - 1 ? "6px" : "0",
                    paddingLeft: colIdx > 0 ? "6px" : "0",
                  }}
                >
                  {renderTile(item, imgWidth)}
                </Column>
              ))}
            </Row>
          ))}
        </Section>
      );
    },

    BentoGrid: ({
      props,
    }: {
      props: {
        heading?: string;
        featured: {
          eyebrow?: string;
          title: string;
          description: string;
          imageUrl?: string;
          imageAlt?: string;
          linkLabel?: string;
          linkHref?: string;
          tone?: "dark" | "tinted" | "surface";
        };
        tiles: Array<{
          eyebrow?: string;
          title: string;
          value?: string;
          description?: string;
          imageUrl?: string;
          imageAlt?: string;
          linkLabel?: string;
          linkHref?: string;
          tone?: "tinted" | "surface" | "accent";
        }>;
      };
    }) => {
      const fTone = props.featured.tone ?? "dark";
      const fBg =
        fTone === "dark" ? "#18181b" : fTone === "tinted" ? "#f4f4f5" : theme.surfaceColor;
      const fTitleColor = fTone === "dark" ? "#ffffff" : theme.textColor;
      const fBodyColor = fTone === "dark" ? "#d4d4d8" : theme.mutedTextColor;
      const fEyebrowColor = fTone === "dark" ? "#a1a1aa" : theme.accentColor;

      const tilePairs = chunkArray(props.tiles, 2);

      return (
        <Section style={{ marginTop: "22px", marginBottom: "22px" }}>
          {props.heading ? (
            <Heading
              as="h2"
              style={{
                margin: "0 0 14px 0",
                fontSize: "18px",
                lineHeight: "25px",
                fontWeight: 700,
                letterSpacing: "-0.015em",
                color: theme.textColor,
              }}
            >
              {props.heading}
            </Heading>
          ) : null}

          {/* Top wide hero Bento tile */}
          <Section
            style={{
              backgroundColor: fBg,
              border: fTone === "dark" ? "1px solid #27272a" : `1px solid ${theme.borderColor}`,
              borderRadius: `${clampRadius(theme.borderRadius, 12)}px`,
              padding: "20px 22px",
              marginBottom: "12px",
            }}
          >
            {props.featured.imageUrl ? (
              <Row>
                <Column style={{ width: "56%", verticalAlign: "middle", paddingRight: "16px" }}>
                  {props.featured.eyebrow ? (
                    <Text
                      style={{
                        margin: "0 0 6px 0",
                        fontSize: "11px",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.08em",
                        color: fEyebrowColor,
                      }}
                    >
                      {props.featured.eyebrow}
                    </Text>
                  ) : null}
                  <Text
                    style={{
                      margin: "0 0 6px 0",
                      fontSize: "18px",
                      lineHeight: "24px",
                      fontWeight: 700,
                      color: fTitleColor,
                    }}
                  >
                    {props.featured.title}
                  </Text>
                  <Text
                    style={{
                      margin: 0,
                      fontSize: "13px",
                      lineHeight: "20px",
                      color: fBodyColor,
                    }}
                  >
                    {props.featured.description}
                  </Text>
                  {props.featured.linkLabel && props.featured.linkHref ? (
                    <Text style={{ margin: "12px 0 0 0", fontSize: "13px" }}>
                      <Link
                        href={props.featured.linkHref}
                        style={{
                          color: fTitleColor,
                          fontWeight: 600,
                          textDecoration: "underline",
                        }}
                      >
                        {props.featured.linkLabel} →
                      </Link>
                    </Text>
                  ) : null}
                </Column>
                <Column style={{ width: "44%", verticalAlign: "middle" }}>
                  <Img
                    src={props.featured.imageUrl}
                    alt={props.featured.imageAlt ?? props.featured.title}
                    width="210"
                    style={{
                      display: "block",
                      width: "100%",
                      height: "auto",
                      borderRadius: `${innerRadius(theme.borderRadius)}px`,
                    }}
                  />
                </Column>
              </Row>
            ) : (
              <>
                {props.featured.eyebrow ? (
                  <Text
                    style={{
                      margin: "0 0 6px 0",
                      fontSize: "11px",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.08em",
                      color: fEyebrowColor,
                    }}
                  >
                    {props.featured.eyebrow}
                  </Text>
                ) : null}
                <Text
                  style={{
                    margin: "0 0 6px 0",
                    fontSize: "19px",
                    lineHeight: "25px",
                    fontWeight: 700,
                    color: fTitleColor,
                  }}
                >
                  {props.featured.title}
                </Text>
                <Text
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    lineHeight: "21px",
                    color: fBodyColor,
                  }}
                >
                  {props.featured.description}
                </Text>
                {props.featured.linkLabel && props.featured.linkHref ? (
                  <Text style={{ margin: "12px 0 0 0", fontSize: "13px" }}>
                    <Link
                      href={props.featured.linkHref}
                      style={{
                        color: fTitleColor,
                        fontWeight: 600,
                        textDecoration: "underline",
                      }}
                    >
                      {props.featured.linkLabel} →
                    </Link>
                  </Text>
                ) : null}
              </>
            )}
          </Section>

          {/* Bottom balanced 2-column Bento tiles */}
          {tilePairs.map((pair, rowIdx) => (
            <Row
              key={rowIdx}
              style={{ marginBottom: rowIdx < tilePairs.length - 1 ? "12px" : "0" }}
            >
              {pair.map((tile, colIdx) => {
                const tTone = tile.tone ?? (colIdx === 0 ? "tinted" : "surface");
                const tBg =
                  tTone === "accent"
                    ? theme.accentColor
                    : tTone === "tinted"
                      ? "#fafaf9"
                      : theme.surfaceColor;
                const tTitle = tTone === "accent" ? theme.accentTextColor : theme.textColor;
                const tMuted = tTone === "accent" ? theme.accentTextColor : theme.mutedTextColor;

                return (
                  <Column
                    key={`${tile.title}-${colIdx}`}
                    style={{
                      width: pair.length === 1 ? "100%" : "50%",
                      verticalAlign: "top",
                      paddingRight: pair.length === 2 && colIdx === 0 ? "6px" : "0",
                      paddingLeft: pair.length === 2 && colIdx === 1 ? "6px" : "0",
                    }}
                  >
                    <Section
                      style={{
                        backgroundColor: tBg,
                        border:
                          tTone === "accent"
                            ? `1px solid ${theme.accentColor}`
                            : `1px solid ${theme.borderColor}`,
                        borderRadius: `${clampRadius(theme.borderRadius, 12)}px`,
                        padding: "16px 18px",
                      }}
                    >
                      {tile.imageUrl ? (
                        <Img
                          src={tile.imageUrl}
                          alt={tile.imageAlt ?? tile.title}
                          width="220"
                          style={{
                            display: "block",
                            width: "100%",
                            height: "auto",
                            borderRadius: `${innerRadius(theme.borderRadius)}px`,
                            marginBottom: "12px",
                          }}
                        />
                      ) : null}
                      {tile.eyebrow ? (
                        <Text
                          style={{
                            margin: "0 0 4px 0",
                            fontSize: "10px",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: "0.08em",
                            color: tMuted,
                          }}
                        >
                          {tile.eyebrow}
                        </Text>
                      ) : null}
                      {tile.value ? (
                        <Text
                          style={{
                            margin: "0 0 4px 0",
                            fontSize: "26px",
                            lineHeight: "30px",
                            fontWeight: 800,
                            letterSpacing: "-0.03em",
                            color: tTitle,
                          }}
                        >
                          {tile.value}
                        </Text>
                      ) : null}
                      <Text
                        style={{
                          margin: tile.description ? "0 0 4px 0" : "0",
                          fontSize: "14px",
                          fontWeight: 600,
                          color: tTitle,
                        }}
                      >
                        {tile.title}
                      </Text>
                      {tile.description ? (
                        <Text
                          style={{
                            margin: 0,
                            fontSize: "13px",
                            lineHeight: "19px",
                            color: tMuted,
                          }}
                        >
                          {tile.description}
                        </Text>
                      ) : null}
                      {tile.linkLabel && tile.linkHref ? (
                        <Text style={{ margin: "10px 0 0 0", fontSize: "12px" }}>
                          <Link
                            href={tile.linkHref}
                            style={{
                              color: tTitle,
                              fontWeight: 600,
                              textDecoration: "underline",
                            }}
                          >
                            {tile.linkLabel} →
                          </Link>
                        </Text>
                      ) : null}
                    </Section>
                  </Column>
                );
              })}
            </Row>
          ))}
        </Section>
      );
    },

    MediaSplit: ({
      props,
    }: {
      props: {
        imagePosition?: "left" | "right";
        eyebrow?: string;
        title: string;
        description: string;
        imageUrl: string;
        imageAlt: string;
        ctaLabel?: string;
        ctaHref?: string;
      };
    }) => {
      const imageRight = props.imagePosition === "right";
      const imageCol = (
        <Column
          style={{
            width: "44%",
            verticalAlign: "top",
            paddingRight: imageRight ? "0" : "18px",
            paddingLeft: imageRight ? "18px" : "0",
          }}
        >
          <Img
            src={props.imageUrl}
            alt={props.imageAlt}
            width="230"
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

      const textCol = (
        <Column style={{ width: "56%", verticalAlign: "top" }}>
          {props.eyebrow ? (
            <Text
              style={{
                margin: "0 0 4px 0",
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
          <Text
            style={{
              margin: "0 0 6px 0",
              fontSize: "17px",
              lineHeight: "24px",
              fontWeight: 700,
              color: theme.textColor,
            }}
          >
            {props.title}
          </Text>
          <Text
            style={{
              margin: 0,
              fontSize: "14px",
              lineHeight: "22px",
              color: theme.mutedTextColor,
            }}
          >
            {props.description}
          </Text>
          {props.ctaLabel && props.ctaHref ? (
            <Text style={{ margin: "10px 0 0 0", fontSize: "13px" }}>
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
        </Column>
      );

      return (
        <Section style={{ marginTop: "20px", marginBottom: "20px" }}>
          <Row>
            {imageRight ? textCol : imageCol}
            {imageRight ? imageCol : textCol}
          </Row>
        </Section>
      );
    },

    ProductShowcase: ({
      props,
    }: {
      props: {
        badge?: string;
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
          width="500"
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            borderRadius: `${innerRadius(theme.borderRadius)}px`,
            marginBottom: "14px",
          }}
        />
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
        <Row>
          <Column>
            <Text
              style={{
                margin: "0 0 6px 0",
                fontSize: "17px",
                fontWeight: 700,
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
                  margin: "0 0 6px 0",
                  fontSize: "16px",
                  fontWeight: 700,
                  color: theme.textColor,
                  textAlign: "right",
                }}
              >
                {props.price}
              </Text>
            </Column>
          ) : null}
        </Row>
        <Text
          style={{
            margin: props.ctaLabel && props.ctaHref ? "0 0 16px 0" : "0",
            fontSize: "14px",
            lineHeight: "22px",
            color: theme.mutedTextColor,
          }}
        >
          {props.description}
        </Text>
        {props.ctaLabel && props.ctaHref ? (
          <Button href={props.ctaHref} style={buttonStyle(theme, "primary")}>
            {props.ctaLabel}
          </Button>
        ) : null}
      </Section>
    ),
  };
}
