// cSpell:disable

import fs from 'node:fs'
import path from 'node:path'
import { codeRules, metadataRules, type Rule, utilsRules } from './lint.rules.ts'

const legacyMarker = '// @ts-nocheck'
const __dirname = import.meta.dirname
const srcDir = path.resolve(__dirname, '..')

function lintFile(filePath: string, getRules: (content: string) => Rule[]): string[] {
  const content = fs.readFileSync(filePath, 'utf8')
  const rules = getRules(content)
  const issues: string[] = []
  for (const rule of rules)
    if (!rule.check(content, filePath)) {
      const errorMessage = typeof rule.error === 'function' ? rule.error(content, filePath) : rule.error
      issues.push(errorMessage)
    }

  return issues
}

// the legacy marker is a type escape hatch, it should not disable the metadata guidelines
function getUserScriptRules(content: string): Rule[] {
  return content.includes(legacyMarker) ? metadataRules : [...metadataRules, ...codeRules]
}

function main() {
  const files = fs
    .readdirSync(srcDir)
    .filter(fileName => fileName.endsWith('.user.js'))
    .map(fileName => path.join(srcDir, fileName))
  const filesWithRules = [...files.map(filePath => ({ filePath, getRules: getUserScriptRules })), { filePath: path.join(srcDir, 'utils.js'), getRules: () => utilsRules }]
  let foundIssues = false
  for (const { filePath, getRules } of filesWithRules) {
    const issues = lintFile(filePath, getRules)
    for (const issue of issues) {
      console.error(`File: ${filePath} - Issue: ${issue}`)
      foundIssues = true
    }
  }
  if (foundIssues) throw new Error('Lint issues found.')
  console.log('All user-scripts passed guideline linting.')
}

main()
