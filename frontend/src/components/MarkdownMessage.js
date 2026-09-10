/**
 * MarkdownMessage — lightweight React Native markdown renderer for chat bubbles.
 *
 * Handles:
 *  - **bold** text
 *  - • bullet / - bullet / * bullet lists  (rendered as indented rows)
 *  - Plain paragraphs / line breaks
 *  - Table rows (| col | col |) → converted to clean "col  col" lines
 *
 * Intentionally small; avoids heavy deps.
 */

import React from 'react';
import { Text, View, StyleSheet } from 'react-native';

// Strip a markdown table row into plain text: "| A | B |" → "A    B"
const tableRowToText = (line) => {
    return line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((cell) => cell.trim())
        .filter(Boolean)
        .join('   ');
};

// Detect separator rows like |---|---|
const isTableSeparator = (line) =>
    /^\|[\s\-|:]+\|$/.test(line.trim());

// Parse a single text segment for **bold** markers and return an array of {text, bold}
const parseBoldSegments = (raw) => {
    const result = [];
    const parts = raw.split(/\*\*(.*?)\*\*/g);
    parts.forEach((part, i) => {
        if (part === '') return;
        result.push({ text: part, bold: i % 2 === 1 });
    });
    return result;
};

const InlineText = ({ text, baseStyle }) => {
    const segments = parseBoldSegments(text);
    if (segments.length === 1 && !segments[0].bold) {
        return <Text style={baseStyle}>{text}</Text>;
    }
    return (
        <Text style={baseStyle}>
            {segments.map((seg, i) => (
                <Text key={i} style={seg.bold ? styles.bold : undefined}>
                    {seg.text}
                </Text>
            ))}
        </Text>
    );
};

const MarkdownMessage = ({ text, textStyle }) => {
    if (!text) return null;

    const rawLines = text.split('\n');

    const blocks = [];
    rawLines.forEach((rawLine, idx) => {
        const line = rawLine;

        // Skip pure separator rows (table dividers)
        if (isTableSeparator(line)) return;

        // Convert table content rows to plain text lines
        if (/^\|/.test(line.trim())) {
            const plain = tableRowToText(line);
            if (plain) blocks.push({ type: 'text', content: plain });
            return;
        }

        // Bullet list items  — -, *, or •
        const bulletMatch = line.match(/^(\s*)([-*•])\s+(.*)/);
        if (bulletMatch) {
            blocks.push({ type: 'bullet', content: bulletMatch[3] });
            return;
        }

        // Headings — strip # marks
        const headingMatch = line.match(/^#{1,3}\s+(.*)/);
        if (headingMatch) {
            blocks.push({ type: 'heading', content: headingMatch[1] });
            return;
        }

        // Empty line → paragraph break (only if not the very first line)
        if (line.trim() === '') {
            if (blocks.length > 0 && blocks[blocks.length - 1].type !== 'space') {
                blocks.push({ type: 'space' });
            }
            return;
        }

        // Normal text
        blocks.push({ type: 'text', content: line });
    });

    return (
        <View style={styles.container}>
            {blocks.map((block, i) => {
                switch (block.type) {
                    case 'heading':
                        return (
                            <InlineText
                                key={i}
                                text={block.content}
                                baseStyle={[textStyle, styles.heading]}
                            />
                        );
                    case 'bullet':
                        return (
                            <View key={i} style={{ marginBottom: 2, paddingLeft: 8 }}>
                                <InlineText
                                    text={`•  ${block.content}`}
                                    baseStyle={textStyle}
                                />
                            </View>
                        );
                    case 'space':
                        return <View key={i} style={styles.spacer} />;
                    default:
                        return (
                            <InlineText key={i} text={block.content} baseStyle={textStyle} />
                        );
                }
            })}
        </View>
    );
};

const getStyles = () => StyleSheet.create({
    container: {
        // Fill the bubble's width so child <Text> wraps instead of overflowing.
        width: '100%',
    },
    heading: {
        fontWeight: '700',
        fontSize: 14,
        marginBottom: 4,
    },
    bulletRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 2,
    },
    bulletDot: {
        marginRight: 6,
        lineHeight: 20,
    },
    bulletText: {
        flex: 1,
        lineHeight: 20,
    },
    bold: {
        fontWeight: '700',
    },
    spacer: {
        height: 6,
    },
});

export default MarkdownMessage;


let _stylesCache = null;
let _stylesTheme = null;

const styles = new Proxy({}, {
  get(target, prop) {
    const theme = global.isDarkMode;
    if (_stylesCache && _stylesTheme === theme) {
      return _stylesCache[prop];
    }
    _stylesTheme = theme;
    _stylesCache = getStyles();
    return _stylesCache[prop];
  },
  ownKeys(target) {
    return Reflect.ownKeys(getStyles());
  },
  getOwnPropertyDescriptor(target, prop) {
    return Reflect.getOwnPropertyDescriptor(getStyles(), prop);
  }
});
