import React, { useMemo } from 'react';
import { MarkdownRenderer } from './MarkdownRenderer';

export interface StreamingMessageProps {
  content: string;
  isStreaming?: boolean;
}

/**
 * StreamingMessage - 流式消息渲染组件
 * 支持流式 Markdown 渲染，智能处理表格、代码块等需要多行才能正确解析的结构。
 *
 * 核心策略：
 * 1. 检测内容末尾是否处于"不完整块"中（表格行、代码块、列表项等）
 * 2. 不完整块保持为纯文本 + 光标，避免不完整 Markdown 语法产生错误渲染
 * 3. 已完成的完整内容通过 MarkdownRenderer 正常渲染
 */
export const StreamingMessage: React.FC<StreamingMessageProps> = ({ content, isStreaming = false }) => {
  const { completedContent, pendingContent } = useMemo(() => {
    if (!content) {
      return { completedContent: '', pendingContent: '', isIncompleteBlock: false };
    }

    const lines = content.split('\n');
    if (lines.length <= 1) {
      // 单行内容，可能是标题/段落开头，作为 pending 处理
      return { completedContent: '', pendingContent: content, isIncompleteBlock: true };
    }

    // 1. 检查代码块状态：奇数个 ``` 表示在代码块内
    const codeBlockMarkers = (content.match(/^```/gm) || []).length;
    const isInCodeBlock = codeBlockMarkers % 2 !== 0;

    if (isInCodeBlock) {
      // 代码块未关闭，全部内容作为 pending（代码块需要完整闭合才能正确渲染）
      return { completedContent: '', pendingContent: content, isIncompleteBlock: true };
    }

    // 2. 检查表格状态：如果末尾几行看起来像表格的一部分，保持为 pending
    const lastLine = lines[lines.length - 1];

    // 检测表格行（以 | 开头或包含 |，且不是普通段落）
    const isTableRow = /^\|?.+\|/.test(lastLine.trim());
    if (isTableRow) {
      // 找到表格起始行，将表格之前的所有内容作为 completed
      let tableStartIndex = lines.length - 1;
      for (let i = lines.length - 2; i >= 0; i--) {
        const trimmed = lines[i].trim();
        // 表格行或分隔行或空行（表格内的空行）
        if (/^\|/.test(trimmed) || /^[-|:\s]+$/.test(trimmed) || trimmed === '') {
          tableStartIndex = i;
        } else {
          break;
        }
      }
      const completed = lines.slice(0, tableStartIndex).join('\n');
      const pending = lines.slice(tableStartIndex).join('\n');
      return {
        completedContent: completed.replace(/\n+$/, ''),
        pendingContent: pending,
        isIncompleteBlock: true,
      };
    }

    // 3. 检查列表状态：如果末尾行是列表项，可能还有后续内容
    const isListItem = /^\s*[-*+]\s/.test(lastLine) || /^\s*\d+\.\s/.test(lastLine);
    if (isListItem) {
      // 列表项，将最后一行作为 pending
      const completed = lines.slice(0, -1).join('\n');
      return {
        completedContent: completed.replace(/\n+$/, ''),
        pendingContent: lastLine,
        isIncompleteBlock: true,
      };
    }

    // 4. 普通多行内容：最后一行作为 pending（可能还在输入中），其余作为 completed
    const completed = lines.slice(0, -1).join('\n');
    const pending = lastLine;

    // 如果 completed 为空但有多行，说明前面都是空行
    if (!completed.trim() && pending) {
      return { completedContent: '', pendingContent: content, isIncompleteBlock: true };
    }

    return {
      completedContent: completed.replace(/\n+$/, ''),
      pendingContent: pending,
      isIncompleteBlock: false,
    };
  }, [content]);

  return (
    <div className="font-mono text-[15px] leading-7">
      {/* 已完成的完整内容 - 渲染为 Markdown */}
      {completedContent && (
        <div className="mb-2">
          <MarkdownRenderer content={completedContent} />
        </div>
      )}

      {/* 未完成的块 / 正在输入的内容 - 显示为纯文本 + 光标 */}
      {pendingContent && (
        <div className="relative inline">
          <span className="whitespace-pre-wrap break-words text-gray-800 dark:text-gray-200">
            {pendingContent}
          </span>
          {isStreaming && (
            <span className="inline-block w-0.5 h-5 ml-0.5 bg-brand-500 animate-pulse align-bottom" />
          )}
        </div>
      )}

      {/* 空内容时显示光标 */}
      {!content && isStreaming && (
        <div className="relative">
          <span className="inline-block w-0.5 h-5 ml-0.5 bg-brand-500 animate-pulse align-bottom" />
        </div>
      )}
    </div>
  );
};
