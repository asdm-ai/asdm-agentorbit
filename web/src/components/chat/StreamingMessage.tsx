import React, { useMemo } from 'react';
import { MarkdownRenderer } from './MarkdownRenderer';

export interface StreamingMessageProps {
  content: string;
  isStreaming?: boolean;
}

/**
 * StreamingMessage - 流式消息渲染组件
 * 支持逐行 Markdown 渲染，完整行立即渲染，正在输入的行保持纯文本
 * 智能处理代码块等特殊情况
 */
export const StreamingMessage: React.FC<StreamingMessageProps> = ({ content, isStreaming = false }) => {
  // 将内容分割为完整行和正在输入的行，同时处理代码块等特殊情况
  const { completedLines, currentLine, inCodeBlock } = useMemo(() => {
    if (!content) {
      return { completedLines: [], currentLine: '', inCodeBlock: false };
    }

    // 查找最后一个换行符的位置
    const lastNewlineIndex = content.lastIndexOf('\n');
    
    if (lastNewlineIndex === -1) {
      // 没有换行符，所有内容都在当前行
      return { completedLines: [], currentLine: content, inCodeBlock: false };
    }

    // 分割已完成的行和当前行
    const completed = content.substring(0, lastNewlineIndex);
    const current = content.substring(lastNewlineIndex + 1);

    // 按换行符分割已完成的行
    const lines = completed.split('\n').filter(line => line !== '');

    // 检测是否在代码块中（计算代码块标记的数量）
    const codeBlockMarkers = (completed.match(/```/g) || []).length;
    const isInCodeBlock = codeBlockMarkers % 2 !== 0;

    // 如果在代码块中，将当前行也加入到待渲染内容中
    if (isInCodeBlock) {
      return { 
        completedLines: [...lines, current], 
        currentLine: '', 
        inCodeBlock: true 
      };
    }

    return { completedLines: lines, currentLine: current, inCodeBlock: false };
  }, [content]);

  return (
    <div className="font-mono text-[15px] leading-7">
      {/* 已完成的行 - 渲染为 Markdown */}
      {completedLines.length > 0 && (
        <div className="mb-2">
          <MarkdownRenderer content={completedLines.join('\n')} />
        </div>
      )}
      
      {/* 正在输入的行 - 显示为纯文本 */}
      {currentLine && (
        <div className="relative inline">
          <span className="whitespace-pre-wrap break-words text-gray-800 dark:text-gray-200">
            {currentLine}
          </span>
          {isStreaming && !inCodeBlock && (
            <span className="inline-block w-0.5 h-5 ml-0.5 bg-brand-500 animate-pulse align-bottom" />
          )}
        </div>
      )}
      
      {/* 如果在代码块中但当前行为空，显示光标在代码块内 */}
      {inCodeBlock && isStreaming && !currentLine && (
        <div className="relative">
          <span className="inline-block w-0.5 h-5 ml-0.5 bg-brand-500 animate-pulse align-bottom" />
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
