import workflowYaml from '../../.github/workflows/build-ipa.yml?raw';
import goEngineSource from '../../ios-engine/main.go?raw';
import bridgingHeader from '../../ios/Appleseum/Bridge/Appleseum-Bridging-Header.h?raw';
import libAppleseumHeader from '../../ios/Appleseum/Bridge/libappleseum.h?raw';
import { SWIFT_CORE_FILES, type SwiftProjectFile } from './swiftCoreFiles';
import { SWIFT_VIEW_FILES } from './swiftViewFiles';

export type { SwiftProjectFile };

export const GITHUB_WORKFLOW_FILE: SwiftProjectFile = {
  path: '.github/workflows/build-ipa.yml',
  folder: 'GitHub Actions',
  name: 'build-ipa.yml',
  language: 'yaml',
  summary: 'Собирает реальный libappleseum.a из hyperion-cs/appleseum v1.2.1 (Go 1.27 c-archive) и упаковывает .ipa.',
  content: workflowYaml,
};

export const GO_ENGINE_FILES: SwiftProjectFile[] = [
  {
    path: 'ios-engine/main.go',
    folder: 'Go Engine (applekit)',
    name: 'main.go',
    language: 'go',
    summary: 'C-archive мост над неизменённым applekit и applekit/ipa из hyperion-cs/appleseum v1.2.1.',
    content: goEngineSource,
  },
];

export const BRIDGE_HEADER_FILES: SwiftProjectFile[] = [
  {
    path: 'Appleseum/Bridge/Appleseum-Bridging-Header.h',
    folder: 'Appleseum/Bridge',
    name: 'Appleseum-Bridging-Header.h',
    language: 'c',
    summary: 'Objective-C/C bridging header для импорта функций libappleseum.a в Swift.',
    content: bridgingHeader,
  },
  {
    path: 'Appleseum/Bridge/libappleseum.h',
    folder: 'Appleseum/Bridge',
    name: 'libappleseum.h',
    language: 'c',
    summary: 'Заголовок экспорта CGo (перезаписывается на macos-latest при go build -buildmode=c-archive).',
    content: libAppleseumHeader,
  },
];

export const ALL_SWIFT_PROJECT_FILES: SwiftProjectFile[] = [
  GITHUB_WORKFLOW_FILE,
  ...GO_ENGINE_FILES,
  ...BRIDGE_HEADER_FILES,
  ...SWIFT_CORE_FILES,
  ...SWIFT_VIEW_FILES,
];

export const PROJECT_FOLDER_ORDER = [
  'GitHub Actions',
  'Go Engine (applekit)',
  'Корень проекта',
  'Appleseum',
  'Appleseum/Bridge',
  'Appleseum/Models',
  'Appleseum/Core',
  'Appleseum/Views',
  'Appleseum/Resources',
];
