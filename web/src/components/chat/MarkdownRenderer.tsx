import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';

export interface MarkdownRendererProps {
  content: string;
  className?: string;
}

/**
 * MarkdownRenderer - Markdown 内容渲染组件
 * 支持 GitHub 风格 Markdown 和代码语法高亮
 */
export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ 
  content, 
  className = '' 
}) => {
  // 检测是否为暗色主题
  const isDarkMode = typeof window !== 'undefined' && 
    document.documentElement.classList.contains('dark');

  return (
    <div className={`markdown-body font-mono text-[15px] leading-5 ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // 代码块渲染
          code({ inline, className: codeClassName, children, ...props }: any) {
            const match = /language-(\w+)/.exec(codeClassName || '');
            const language = match ? match[1] : '';
            
            if (!inline && language) {
              return (
                <div className="relative group my-5">
                  {/* 语言标签 */}
                  <div className="absolute top-0 left-0 px-3 py-1 text-xs font-semibold font-mono text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800/80 border-b border-r border-gray-200 dark:border-gray-700 rounded-br-md">
                    {language.toUpperCase()}
                  </div>
                  {/* 代码块 */}
                  <SyntaxHighlighter
                    style={isDarkMode ? oneDark : oneLight}
                    language={language}
                    PreTag="div"
                    customStyle={{
                      margin: 0,
                      borderRadius: '0.5rem',
                      paddingTop: '2.25rem',
                      paddingBottom: '1rem',
                      fontSize: '0.875rem',
                      fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                      lineHeight: '1.5',
                    }}
                    codeTagProps={{
                      style: {
                        fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                      }
                    }}
                    {...props}
                  >
                    {String(children).replace(/\n$/, '')}
                  </SyntaxHighlighter>
                </div>
              );
            }
            
            // 内联代码
            return (
              <code 
                className="px-1.5 py-0.5 mx-0.5 text-[13px] font-mono font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 rounded border border-blue-200 dark:border-blue-800"
                {...props}
              >
                {children}
              </code>
            );
          },
          
          // 段落
          p({ children }) {
            return <p className="my-3 text-gray-800 dark:text-gray-200 font-mono">{children}</p>;
          },
          
          // 标题 - 统一字体大小，通过粗细区分
          h1({ children }) {
            return <h1 className="font-bold my-5 mt-8 first:mt-0 text-gray-900 dark:text-white tracking-tight font-mono">{children}</h1>;
          },
          h2({ children }) {
            return <h2 className="font-bold my-4 mt-6 first:mt-0 text-gray-900 dark:text-white tracking-tight font-mono">{children}</h2>;
          },
          h3({ children }) {
            return <h3 className="font-semibold my-3 mt-5 first:mt-0 text-gray-900 dark:text-white font-mono">{children}</h3>;
          },
          h4({ children }) {
            return <h4 className="font-semibold my-3 mt-4 first:mt-0 text-gray-900 dark:text-white font-mono">{children}</h4>;
          },
          h5({ children }) {
            return <h5 className="font-medium my-3 mt-4 first:mt-0 text-gray-900 dark:text-white font-mono">{children}</h5>;
          },
          h6({ children }) {
            return <h6 className="font-medium my-3 mt-4 first:mt-0 text-gray-700 dark:text-gray-300 font-mono">{children}</h6>;
          },
          
          // 列表
          ul({ children }) {
            return <ul className="list-disc list-outside ml-6 my-4 space-y-1.5 text-gray-800 dark:text-gray-200 font-mono">{children}</ul>;
          },
          ol({ children }) {
            return <ol className="list-decimal list-outside ml-6 my-4 space-y-1.5 text-gray-800 dark:text-gray-200 font-mono">{children}</ol>;
          },
          li({ children }) {
            return <li className="pl-1 font-mono">{children}</li>;
          },
          
          // 引用
          blockquote({ children }) {
            return (
              <blockquote className="border-l-4 border-brand-500 pl-4 pr-4 py-2 my-4 bg-gradient-to-r from-gray-50 to-transparent dark:from-gray-800/50 dark:to-transparent text-gray-700 dark:text-gray-300 italic rounded-r-md font-mono">
                {children}
              </blockquote>
            );
          },
          
          // 链接
          a({ href, children }) {
            return (
              <a 
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 underline decoration-brand-300 dark:decoration-brand-600 hover:decoration-brand-600 dark:hover:decoration-brand-400 transition-colors font-mono"
              >
                {children}
              </a>
            );
          },
          
          // 表格
          table({ children }) {
            return (
              <div className="overflow-x-auto my-5 rounded-lg border border-gray-200 dark:border-gray-700">
                <table className="min-w-full text-sm font-mono">
                  {children}
                </table>
              </div>
            );
          },
          thead({ children }) {
            return <thead className="bg-gray-50 dark:bg-gray-800/80 font-mono">{children}</thead>;
          },
          th({ children }) {
            return (
              <th className="border-b border-gray-200 dark:border-gray-700 px-4 py-3 text-left font-semibold text-gray-900 dark:text-gray-100 font-mono">
                {children}
              </th>
            );
          },
          td({ children }) {
            return (
              <td className="border-b border-gray-100 dark:border-gray-800 px-4 py-3 text-gray-700 dark:text-gray-300 font-mono">
                {children}
              </td>
            );
          },
          tbody({ children }) {
            return <tbody className="divide-y divide-gray-100 dark:divide-gray-800">{children}</tbody>;
          },
          
          // 水平线
          hr() {
            return <hr className="my-8 border-gray-200 dark:border-gray-700" />;
          },
          
          // 图片
          img({ src, alt }) {
            return (
              <img 
                src={src} 
                alt={alt} 
                className="max-w-full h-auto rounded-lg my-4 shadow-lg"
                loading="lazy"
              />
            );
          },
          
          // 删除线
          del({ children }) {
            return <del className="line-through text-gray-500 dark:text-gray-400 font-mono">{children}</del>;
          },
          
          // 强调
          strong({ children }) {
            return <strong className="font-semibold text-gray-900 dark:text-white font-mono">{children}</strong>;
          },
          em({ children }) {
            return <em className="italic font-mono">{children}</em>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
