import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Code2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileDiff,
  FlaskConical,
  FolderPlus,
  FolderSearch,
  Globe,
  Laptop,
  Layers,
  Lock,
  Play,
  Plus,
  Puzzle,
  RefreshCw,
  Rocket,
  RotateCcw,
  ScanSearch,
  Send,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../api.js';
import {
  AppPlatformTarget,
  ArchitectDeployResult,
  ArchitectFileInfo,
  ArchitectMessage,
  ArchitectProjectInfo,
  ArchitectProposalBatch,
  ArchitectScope,
  ArchitectTypeCheckResult,
  CloudProviderTarget,
  CloudStackRecord,
  HostedDomainRecord,
  RaAreaDefinition,
  SandboxRunResult,
  SovereignLockStatus,
} from '../types.js';

interface SelfArchitectViewProps {
  isAdmin: boolean;
  onRequireAdmin: () => void;
  initialPrompt?: string | null;
  phoneSyncState?: {
    revision: number;
    updatedAt: string;
    sourceLabel: string;
    lastSummary: string;
  } | null;
  onOpenPhoneSync?: () => void;
}

type StudioViewTab = 'app_source' | 'sandbox' | 'domains' | 'clouds';

type DomainWithInfra = HostedDomainRecord & {
  infra?: {
    hostedPath: string;
    dnsRecords: Array<{ type: string; name: string; value: string; ttl: string }>;
    caddyfile: string;
    nginxConfig: string;
  };
};

export const SelfArchitectView: React.FC<SelfArchitectViewProps> = ({
  isAdmin,
  onRequireAdmin,
  initialPrompt,
  phoneSyncState = null,
  onOpenPhoneSync,
}) => {
  const [studioTab, setStudioTab] = useState<StudioViewTab>(isAdmin ? 'app_source' : 'sandbox');
  const effectiveTab: StudioViewTab = !isAdmin && studioTab === 'app_source' ? 'sandbox' : studioTab;
  const scope: ArchitectScope = effectiveTab === 'app_source' ? 'app_source' : 'sandbox';

  const [projects, setProjects] = useState<ArchitectProjectInfo[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('default');
  const [areas, setAreas] = useState<RaAreaDefinition[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('all');

  const [domains, setDomains] = useState<DomainWithInfra[]>([]);
  const [clouds, setClouds] = useState<CloudStackRecord[]>([]);
  const [sovereignStatus, setSovereignStatus] = useState<SovereignLockStatus | null>(null);

  const [appTarget, setAppTarget] = useState<AppPlatformTarget>('auto');
  const [autoApply, setAutoApply] = useState<boolean>(true);
  const [testUntilWorking, setTestUntilWorking] = useState<boolean>(true);
  const [autoDeploy, setAutoDeploy] = useState<boolean>(true);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [deploying, setDeploying] = useState<boolean>(false);
  const [deployStage, setDeployStage] = useState<string | null>(null);
  const [lastDeployment, setLastDeployment] = useState<ArchitectDeployResult | null>(null);
  const [messages, setMessages] = useState<ArchitectMessage[]>([]);
  const [batches, setBatches] = useState<ArchitectProposalBatch[]>([]);
  const [files, setFiles] = useState<ArchitectFileInfo[]>([]);
  const [pinnedFiles, setPinnedFiles] = useState<string[]>([]);
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [fileFilter, setFileFilter] = useState('');

  const [prompt, setPrompt] = useState(initialPrompt?.trim() || '');
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setPrompt(initialPrompt.trim());
    }
  }, [initialPrompt]);
  const [busyBatchId, setBusyBatchId] = useState<string | null>(null);
  const [revertingStable, setRevertingStable] = useState<boolean>(false);
  const [typeChecking, setTypeChecking] = useState(false);
  const [lastTypeCheck, setLastTypeCheck] = useState<ArchitectTypeCheckResult | null>(null);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [expandedBatches, setExpandedBatches] = useState<Record<string, boolean>>({});
  const [viewModeByEditKey, setViewModeByEditKey] = useState<Record<string, 'diff' | 'full'>>({});

  // Inspect file modal & multi-file live preview modal
  const [inspectedFile, setInspectedFile] = useState<{ path: string; content: string } | null>(null);
  const [previewFrame, setPreviewFrame] = useState<{ title: string; url: string } | null>(null);

  // Real-time self-scan & isolated sandbox writer/runner modal
  const [scanningAndRepairing, setScanningAndRepairing] = useState(false);
  const [showSandboxRunner, setShowSandboxRunner] = useState(false);
  const [sandboxRunFilePath, setSandboxRunFilePath] = useState('sandbox_probe.js');
  const [sandboxRunLanguage, setSandboxRunLanguage] = useState<'js' | 'html'>('js');
  const [sandboxRunCode, setSandboxRunCode] = useState(
    "// Runs safely in Zaric's isolated V8 VM (3s timeout, no host fs/process access)\nconst checks = ['privacy-perimeter', 'worker-sync', 'pyramid-log'];\nconsole.log('Zaric sandbox active checks:', checks.join(', '));\n({ status: 'ok', activeModules: checks.length });"
  );
  const [runningSandboxCode, setRunningSandboxCode] = useState(false);
  const [sandboxRunResult, setSandboxRunResult] = useState<SandboxRunResult | null>(null);

  // Create New Project / App form modal state
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [newProjectKind, setNewProjectKind] = useState<'app' | 'domain' | 'cloud'>('app');

  // Domains studio form
  const [domTitle, setDomTitle] = useState('');
  const [domHostname, setDomHostname] = useState('');
  const [domTargetType, setDomTargetType] = useState<'project' | 'ra_area'>('project');
  const [domAreaId, setDomAreaId] = useState('saga');
  const [domProjectId, setDomProjectId] = useState('');
  const [domSslMode, setDomSslMode] = useState<'auto_proxy' | 'cloudflare' | 'caddy'>('auto_proxy');
  const [creatingDomain, setCreatingDomain] = useState(false);
  const [verifyingDomainId, setVerifyingDomainId] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null);

  // Clouds studio form
  const [cloudName, setCloudName] = useState('');
  const [cloudProvider, setCloudProvider] = useState<CloudProviderTarget>('gcp_cloud_run');
  const [cloudRegion, setCloudRegion] = useState('us-west1');
  const [cloudServices, setCloudServices] = useState('api-gateway, web-app, postgres-db, object-storage');
  const [creatingCloud, setCreatingCloud] = useState(false);
  const [kvDraftByCloud, setKvDraftByCloud] = useState<Record<string, { key: string; value: string }>>({});

  const chatEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isAdmin && studioTab === 'app_source') {
      setStudioTab('sandbox');
    }
  }, [isAdmin, studioTab]);

  useEffect(() => {
    loadInitialData();
  }, [isAdmin]);

  useEffect(() => {
    if (effectiveTab === 'app_source' || effectiveTab === 'sandbox') {
      loadFilesForScope(scope, selectedProjectId);
      setPinnedFiles([]);
    }
  }, [effectiveTab, selectedProjectId, isAdmin]);

  useEffect(() => {
    const parent = chatEndRef.current?.parentElement;
    if (parent) {
      parent.scrollTop = parent.scrollHeight;
    }
  }, [messages.length, isGenerating]);

  const loadInitialData = async () => {
    try {
      const targetScope: ArchitectScope = isAdmin && studioTab === 'app_source' ? 'app_source' : 'sandbox';
      const [stateRes, filesRes, areasRes, projectsRes, domainsRes, cloudsRes, sovRes] = await Promise.all([
        api.getArchitectState().catch(() => null),
        api.getArchitectFiles(targetScope, selectedProjectId).catch(() => null),
        isAdmin ? api.getArchitectAreas().catch(() => null) : Promise.resolve(null),
        api.getArchitectProjects().catch(() => null),
        api.getArchitectDomains().catch(() => null),
        api.getArchitectClouds().catch(() => null),
        isAdmin ? api.getSovereignStatus().catch(() => null) : Promise.resolve(null),
      ]);
      if (stateRes) {
        setMessages(stateRes.messages || []);
        setBatches(stateRes.batches || []);
        setLastDeployment(stateRes.lastDeployment || null);
        if (stateRes.batches?.[0]) {
          setExpandedBatches({ [stateRes.batches[0].id]: true });
        }
      }
      if (filesRes) setFiles(filesRes.files || []);
      if (areasRes) setAreas(areasRes.areas || []);
      if (projectsRes) setProjects(projectsRes.projects || []);
      if (domainsRes) setDomains(domainsRes.domains || []);
      if (cloudsRes) setClouds(cloudsRes.clouds || []);
      if (sovRes?.status) {
        setSovereignStatus(sovRes.status);
      }
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Could not load Live Code & Cloud Studio state.' });
    }
  };

  const loadFilesForScope = async (targetScope: ArchitectScope, projId?: string) => {
    try {
      const res = await api.getArchitectFiles(
        targetScope,
        targetScope === 'sandbox' ? projId : undefined
      );
      setFiles(res.files || []);
    } catch {
      // ignore if session locked
    }
  };

  const refreshProjectsDomainsClouds = async () => {
    try {
      const [pRes, dRes, cRes] = await Promise.all([
        api.getArchitectProjects(),
        api.getArchitectDomains(),
        api.getArchitectClouds(),
      ]);
      setProjects(pRes.projects || []);
      setDomains(dRes.domains || []);
      setClouds(cRes.clouds || []);
    } catch {
      // ignore
    }
  };

  const handleSelectAreaForRebuild = (areaId: string) => {
    setSelectedAreaId(areaId);
    if (areaId === 'new_area') {
      setPinnedFiles(['src/App.tsx', 'src/components/Header.tsx', 'src/components/Sidebar.tsx', 'src/api.ts']);
      setPrompt(
        'Create a brand-new area/tab inside Zaric (component + backend engine + navigation + API wiring) for: '
      );
      composerRef.current?.focus();
      return;
    }
    const found = areas.find(a => a.id === areaId);
    if (!found) {
      setPinnedFiles([]);
      return;
    }
    const combined = [...found.uiFiles, ...found.serverFiles].slice(0, 6);
    setPinnedFiles(combined);
    setPrompt(`Rebuild and upgrade the "${found.label}" area (${found.uiFiles.join(', ')}): `);
    composerRef.current?.focus();
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    try {
      const res = await api.createArchitectProject({
        name: newProjectName.trim(),
        kind: newProjectKind,
        description: newProjectDesc.trim() || undefined,
        target: appTarget,
      });
      setProjects(res.projects || []);
      setSelectedProjectId(res.project.id);
      setStudioTab('sandbox');
      setShowNewProjectModal(false);
      setNewProjectName('');
      setNewProjectDesc('');
      setBanner({
        kind: 'success',
        text: `Created isolated workspace "${res.project.name}". Ask Ra to build any software here.`,
      });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Could not create project.' });
    }
  };

  const handleDeleteProject = async (projId: string) => {
    try {
      const res = await api.deleteArchitectProject(projId);
      setProjects(res.projects || []);
      if (selectedProjectId === projId) {
        setSelectedProjectId('default');
      }
      setBanner({ kind: 'info', text: `Deleted project workspace "${projId}".` });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Failed to delete project.' });
    }
  };

  const handleCreateDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domTitle.trim() || creatingDomain) return;
    setCreatingDomain(true);
    setBanner(null);
    try {
      const res = await api.createArchitectDomain({
        title: domTitle.trim(),
        hostname: domHostname.trim() || undefined,
        targetType: domTargetType,
        projectId: domTargetType === 'project' && domProjectId ? domProjectId : undefined,
        areaId: domTargetType === 'ra_area' ? domAreaId : undefined,
        sslMode: domSslMode,
      });
      setProjects(res.projects || []);
      const dRes = await api.getArchitectDomains();
      setDomains(dRes.domains || []);
      setDomTitle('');
      setDomHostname('');
      setBanner({
        kind: 'success',
        text: `Domain "${res.domain.title}" created live at /d/${res.domain.slug}/`,
      });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Could not create domain.' });
    } finally {
      setCreatingDomain(false);
    }
  };

  const handleVerifyDomainDns = async (id: string) => {
    setVerifyingDomainId(id);
    try {
      const res = await api.verifyArchitectDomainDns(id);
      setDomains(prev => prev.map(d => (d.id === id ? res.domain : d)));
      setBanner({
        kind: res.domain.lastDnsCheck?.resolved ? 'success' : 'info',
        text: res.domain.lastDnsCheck?.message || 'DNS check completed.',
      });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'DNS check failed.' });
    } finally {
      setVerifyingDomainId(null);
    }
  };

  const handleDeleteDomain = async (id: string) => {
    try {
      await api.deleteArchitectDomain(id);
      setDomains(prev => prev.filter(d => d.id !== id));
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Failed to delete domain.' });
    }
  };

  const handleCreateCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudName.trim() || creatingCloud) return;
    setCreatingCloud(true);
    setBanner(null);
    try {
      const services = cloudServices
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const res = await api.createArchitectCloud({
        name: cloudName.trim(),
        provider: cloudProvider,
        region: cloudRegion.trim() || undefined,
        services,
      });
      setClouds(prev => [res.cloud, ...prev]);
      setProjects(res.projects || []);
      setCloudName('');
      setBanner({
        kind: 'success',
        text: `Cloud stack "${res.cloud.name}" scaffolded with Terraform, Docker Compose, Kubernetes YAML & persistent KV in project "${res.cloud.projectId}".`,
      });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Failed to provision cloud stack.' });
    } finally {
      setCreatingCloud(false);
    }
  };

  const handleSaveCloudKv = async (cloudId: string, key: string, value: string | null) => {
    try {
      const res = await api.updateArchitectCloudKv(cloudId, key, value);
      setClouds(prev => prev.map(c => (c.id === cloudId ? res.cloud : c)));
      if (value !== null) {
        setKvDraftByCloud(prev => ({ ...prev, [cloudId]: { key: '', value: '' } }));
      }
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Failed to update Cloud KV.' });
    }
  };

  const handleDeleteCloud = async (id: string) => {
    try {
      await api.deleteArchitectCloud(id);
      setClouds(prev => prev.filter(c => c.id !== id));
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Failed to delete cloud stack.' });
    }
  };

  const handleCopyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedSnippet(label);
      setTimeout(() => setCopiedSnippet(null), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleSendPrompt = async (overrideText?: string) => {
    const text = (overrideText ?? prompt).trim();
    if (!text || isGenerating) return;

    const pendingId = `pending-${Date.now()}`;
    const optimisticUserMsg: ArchitectMessage = {
      id: pendingId,
      sender: 'admin',
      content: text,
      timestamp: new Date().toISOString(),
      scope,
      projectId: scope === 'sandbox' ? selectedProjectId : undefined,
      appTarget: scope === 'sandbox' ? appTarget : undefined,
    };

    if (!overrideText) {
      setPrompt('');
    }
    setBanner(null);
    setMessages(prev => [...prev, optimisticUserMsg]);
    setIsGenerating(true);

    try {
      const res = await api.converseArchitect({
        prompt: text,
        scope,
        projectId: scope === 'sandbox' ? selectedProjectId : undefined,
        appTarget: scope === 'sandbox' ? appTarget : undefined,
        pinnedFiles,
        applyImmediate: autoApply,
        testUntilWorking,
      });

      setMessages(prev => [
        ...prev.filter(m => m.id !== pendingId),
        res.userMessage,
        res.raMessage,
      ]);
      const finalBatch = res.applyResult?.batch || res.batch;
      const verification = res.testVerification || res.applyResult?.testVerification;
      if (finalBatch) {
        setBatches(prev => [finalBatch, ...prev]);
        setExpandedBatches(prev => ({ ...prev, [finalBatch.id]: true }));
      }
      if (res.applyResult?.typeCheckResult) {
        setLastTypeCheck(res.applyResult.typeCheckResult);
      }
      if (res.applyResult?.autoReverted) {
        setBanner({
          kind: 'error',
          text:
            verification?.message ||
            'Zaric drafted the update, but verification failed so it auto-reverted. Click "Test Loop & Update" or "Let Zaric Auto-Fix Errors" on the batch.',
        });
      } else if (res.applyResult?.success) {
        await Promise.all([
          loadFilesForScope(scope, selectedProjectId),
          refreshProjectsDomainsClouds(),
        ]);
        if (scope === 'app_source' && autoDeploy) {
          await handleDeployLive(finalBatch?.requiresServerRestart ? 'build_and_restart' : 'build_only');
          return;
        }
        const restartHint = finalBatch?.requiresServerRestart
          ? ' Server file updated — click Build & Deploy Live to activate backend changes.'
          : finalBatch?.clientUpdated
          ? ' UI updated — click Build & Deploy Live or Reload App.'
          : '';
        setBanner({
          kind: 'success',
          text: verification?.message
            ? `${verification.message}${restartHint}`
            : `Command built & verified cleanly.${restartHint}`,
        });
        return;
      }
      await loadFilesForScope(scope, selectedProjectId);
    } catch (err: any) {
      setMessages(prev => prev.filter(m => m.id !== pendingId));
      if (!overrideText) {
        setPrompt(text);
      }
      setBanner({ kind: 'error', text: err?.message || 'Zaric failed to respond.' });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeployLive = async (
    mode: 'build_and_restart' | 'build_only' | 'restart_only' = 'build_and_restart'
  ) => {
    if (deploying) return;
    setDeploying(true);
    setBanner(null);
    setDeployStage(
      mode === 'restart_only'
        ? 'Restarting live Ra server...'
        : 'Running TypeScript check & rebuilding live Vite bundle...'
    );

    try {
      const preHealth = await api.checkHealth().catch(() => null);
      const previousBootId = preHealth?.bootId || null;

      const res = await api.deployArchitectBuild(mode);
      setLastDeployment(res.deployment);
      if (res.deployment?.typeCheck) {
        setLastTypeCheck(res.deployment.typeCheck);
      }

      if (!res.success || res.deployment.status === 'failed') {
        setBanner({
          kind: 'error',
          text: res.deployment?.message || 'Build failed before deployment. Existing live app was kept safe.',
        });
        return;
      }

      if (res.deployment.restartTriggered) {
        setDeployStage('Hot-restarting Ra server on port 3000 & waiting for health check...');
        const deadline = Date.now() + 28000;
        let cameBack = false;
        while (Date.now() < deadline) {
          await new Promise(r => setTimeout(r, 450));
          try {
            const h = await api.checkHealth();
            if (h.status === 'online' && (!previousBootId || (h.bootId && h.bootId !== previousBootId))) {
              cameBack = true;
              break;
            }
          } catch {
            // Expected briefly while server closes & rebinds port 3000
          }
        }

        if (cameBack) {
          setLastDeployment(prev => (prev ? { ...prev, status: 'built' } : prev));
          setBanner({
            kind: 'success',
            text: 'Live build & server re-deployment complete! Reloading Ra with your updated code...',
          });
          setTimeout(() => window.location.reload(), 900);
        } else {
          setBanner({
            kind: 'info',
            text: 'Build succeeded and server restart was triggered. Click Reload App in a moment to reconnect.',
          });
        }
      } else {
        setBanner({
          kind: 'success',
          text: `Live frontend build passed (${res.deployment.durationMs}ms)! Reloading Ra with updated UI...`,
        });
        setTimeout(() => window.location.reload(), 900);
      }
    } catch (err: any) {
      setBanner({
        kind: 'error',
        text: err?.message || 'Live build & re-deploy failed.',
      });
    } finally {
      setDeploying(false);
      setDeployStage(null);
    }
  };

  const handleDownloadSandboxZip = async (projId?: string) => {
    setIsZipping(true);
    setBanner(null);
    try {
      const filename = await api.downloadArchitectSandboxZip(projId ?? selectedProjectId);
      setBanner({
        kind: 'success',
        text: `Packaged complete project into ${filename}.`,
      });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Could not export app ZIP.' });
    } finally {
      setIsZipping(false);
    }
  };

  const handleApplyBatch = async (batchId: string) => {
    setBusyBatchId(batchId);
    setBanner(null);
    try {
      const res = await api.applyArchitectBatch(batchId, { testUntilWorking });
      setBatches(prev => prev.map(b => (b.id === batchId ? res.batch : b)));
      if (res.typeCheckResult) {
        setLastTypeCheck(res.typeCheckResult);
      }

      if (res.autoReverted) {
        setBanner({
          kind: 'error',
          text:
            res.testVerification?.message ||
            'Verification failed, so Zaric automatically restored your previous files. Click "Test Loop & Update" or "Let Zaric Auto-Fix Errors".',
        });
      } else {
        await Promise.all([
          loadFilesForScope(res.batch.scope, res.batch.projectId || selectedProjectId),
          refreshProjectsDomainsClouds(),
        ]);
        if (res.batch.scope === 'app_source' && autoDeploy) {
          await handleDeployLive(res.batch.requiresServerRestart ? 'build_and_restart' : 'build_only');
          return;
        }
        const restartHint = res.batch.requiresServerRestart
          ? ' Server module updated — click Build & Deploy Live to activate backend changes.'
          : res.batch.clientUpdated
          ? ' UI code updated — click Build & Deploy Live or Reload App.'
          : '';
        setBanner({
          kind: 'success',
          text: res.testVerification?.message
            ? `${res.testVerification.message}${restartHint}`
            : `Code update applied & verified cleanly.${restartHint}`,
        });
      }
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Failed to apply update batch.' });
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleTestAndApplyBatch = async (batchId: string) => {
    setBusyBatchId(batchId);
    setBanner(null);
    try {
      const res = await api.testAndApplyArchitectUpdate({
        batchId,
        maxAttempts: 3,
      });
      const updatedBatch = res.batch;
      if (updatedBatch) {
        setBatches(prev => prev.map(b => (b.id === updatedBatch.id ? updatedBatch : b)));
      }
      if (res.testVerification?.typeCheck) {
        setLastTypeCheck(res.testVerification.typeCheck);
      }
      if (!res.success || res.autoReverted) {
        setBanner({
          kind: 'error',
          text:
            res.testVerification?.message ||
            'Test-until-working loop failed across repair attempts and kept your previous code untouched.',
        });
      } else if (updatedBatch) {
        await Promise.all([
          loadFilesForScope(updatedBatch.scope, updatedBatch.projectId || selectedProjectId),
          refreshProjectsDomainsClouds(),
        ]);
        const restartHint = updatedBatch.requiresServerRestart
          ? ' Server module updated — click Build & Deploy Live to activate backend changes.'
          : updatedBatch.clientUpdated
          ? ' UI code updated — click Build & Deploy Live or Reload App.'
          : '';
        setBanner({
          kind: 'success',
          text: `${res.testVerification.message}${restartHint}`,
        });
      } else {
        setBanner({
          kind: 'success',
          text: res.testVerification?.message || 'Test-until-working verification passed.',
        });
      }
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Test-until-working loop failed.' });
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleAutoFixBatch = async (batchId: string) => {
    setBusyBatchId(batchId);
    setBanner(null);
    try {
      const res = await api.autoFixArchitectBatch(batchId);
      setMessages(prev => [...prev, res.userMessage, res.raMessage]);
      if (res.batch) {
        setBatches(prev => [res.batch!, ...prev]);
        setExpandedBatches(prev => ({ ...prev, [res.batch!.id]: true }));
        setBanner({
          kind: 'info',
          text: 'Ra generated a repaired patch addressing the TypeScript compiler errors. Review and apply when ready.',
        });
      }
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Auto-fix attempt failed.' });
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleRollbackBatch = async (batchId: string) => {
    setBusyBatchId(batchId);
    setBanner(null);
    try {
      const res = await api.rollbackArchitectBatch(batchId);
      setBatches(prev => prev.map(b => (b.id === batchId ? res.batch : b)));
      await loadFilesForScope(res.batch.scope, res.batch.projectId || selectedProjectId);
      setBanner({
        kind: 'info',
        text: 'Update rolled back cleanly to the exact pre-change snapshot.',
      });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Rollback failed.' });
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleRevertToLastStable = async () => {
    if (revertingStable) return;
    setRevertingStable(true);
    setBanner(null);
    try {
      const res = await api.revertArchitectToLastStable({
        scope,
        projectId: scope === 'sandbox' ? selectedProjectId : undefined,
      });
      setBatches(prev => prev.map(b => (b.id === res.batch.id ? res.batch : b)));
      await Promise.all([
        loadFilesForScope(scope, selectedProjectId),
        refreshProjectsDomainsClouds(),
      ]);
      setBanner({
        kind: 'success',
        text:
          res.batch.scope === 'app_source'
            ? `${res.message} Click Reload App or Build & Deploy Live if needed.`
            : res.message,
      });
    } catch (err: any) {
      setBanner({
        kind: 'error',
        text: err?.message || 'No previously verified working update is available to revert.',
      });
    } finally {
      setRevertingStable(false);
    }
  };

  const handleRejectBatch = async (batchId: string) => {
    setBusyBatchId(batchId);
    try {
      const res = await api.rejectArchitectBatch(batchId);
      setBatches(prev => prev.map(b => (b.id === batchId ? res.batch : b)));
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Could not reject batch.' });
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleRunTypeCheck = async () => {
    setTypeChecking(true);
    setBanner(null);
    try {
      const res = await api.runArchitectTypeCheck();
      setLastTypeCheck(res.result);
      setBanner({
        kind: res.result.passed ? 'success' : 'error',
        text: res.result.passed
          ? `TypeScript verification passed in ${res.result.durationMs}ms (0 errors).`
          : 'TypeScript compiler reported errors — see output below.',
      });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'TypeScript check failed.' });
    } finally {
      setTypeChecking(false);
    }
  };

  const handleScanAndRepairApp = async () => {
    if (scanningAndRepairing) return;
    setScanningAndRepairing(true);
    setBanner(null);
    try {
      const res = await api.runWorldEvolutionCycle(
        'Real-time Zaric self-scan and repair across workspace UI and server health'
      );
      await loadInitialData();
      setBanner({
        kind: 'success',
        text: `Self-Scan Complete: ${res.summary}`,
      });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Real-time self-scan failed.' });
    } finally {
      setScanningAndRepairing(false);
    }
  };

  const handleSaveAndRunSandbox = async (executeAfterWrite: boolean) => {
    if (runningSandboxCode) return;
    setRunningSandboxCode(true);
    setBanner(null);
    try {
      const targetPath = sandboxRunFilePath.trim() || (sandboxRunLanguage === 'html' ? 'preview.html' : 'sandbox_probe.js');
      await api.writeArchitectSandboxFile({
        projectId: selectedProjectId,
        filePath: targetPath,
        content: sandboxRunCode,
      });
      await loadFilesForScope('sandbox', selectedProjectId);
      if (executeAfterWrite) {
        const res = await api.runArchitectSandboxCode({
          projectId: selectedProjectId,
          filePath: targetPath,
          code: sandboxRunCode,
          language: sandboxRunLanguage,
        });
        setSandboxRunResult(res.result);
      } else {
        setBanner({ kind: 'success', text: `Saved ${targetPath} in isolated sandbox.` });
      }
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Sandbox execution failed.' });
    } finally {
      setRunningSandboxCode(false);
    }
  };

  const handleInspectFile = async (filePath: string) => {
    try {
      const res = await api.readArchitectFile(
        scope,
        filePath,
        scope === 'sandbox' ? selectedProjectId : undefined
      );
      setInspectedFile({ path: res.path, content: res.content });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Could not read file.' });
    }
  };

  const handleOpenMultiFilePreview = () => {
    const hasEntry = files.some(
      f => f.path.toLowerCase() === 'index.html' || f.path.toLowerCase().endsWith('/index.html')
    );
    if (!hasEntry) {
      setBanner({
        kind: 'info',
        text: 'No index.html found in this project yet. Ask Ra to build a Web/Domain/PWA app first.',
      });
      return;
    }
    const proj = projects.find(p => p.id === selectedProjectId);
    setPreviewFrame({
      title: proj?.name || selectedProjectId,
      url: `/preview/${encodeURIComponent(selectedProjectId)}/`,
    });
  };

  const handleClearChat = async () => {
    try {
      await api.clearArchitectChat();
      setMessages([]);
      setBanner({ kind: 'info', text: 'Architect conversation cleared. Update snapshots remain preserved.' });
    } catch (err: any) {
      setBanner({ kind: 'error', text: err?.message || 'Failed to clear thread.' });
    }
  };

  const togglePinFile = (filePath: string) => {
    setPinnedFiles(prev =>
      prev.includes(filePath) ? prev.filter(p => p !== filePath) : [...prev, filePath].slice(0, 6)
    );
  };

  const seedIterationPrompt = (batch: ArchitectProposalBatch) => {
    if (batch.scope === 'sandbox' && batch.projectId) {
      setSelectedProjectId(batch.projectId);
    }
    setStudioTab(batch.scope === 'app_source' ? 'app_source' : 'sandbox');
    setPinnedFiles(batch.edits.map(e => e.filePath).slice(0, 6));
    setPrompt(`Update or fix "${batch.planSummary}": `);
    composerRef.current?.focus();
  };

  const renderDiffLines = (diffText: string) => {
    const lines = diffText.split('\n');
    return (
      <div className="font-mono text-[11px] leading-relaxed overflow-x-auto bg-[#06060a] rounded-lg border border-[#222232] p-2.5 max-h-72 overflow-y-auto">
        {lines.map((line, i) => {
          const isAdd = line.startsWith('+') && !line.startsWith('+++');
          const isDel = line.startsWith('-') && !line.startsWith('---');
          const isHeader = line.startsWith('---') || line.startsWith('+++') || line.startsWith('@@');
          return (
            <div
              key={i}
              className={`whitespace-pre px-1.5 rounded-sm ${
                isAdd
                  ? 'bg-emerald-950/50 text-emerald-300'
                  : isDel
                  ? 'bg-red-950/50 text-red-300'
                  : isHeader
                  ? 'text-amber-400 font-semibold'
                  : 'text-zinc-400'
              }`}
            >
              {line || ' '}
            </div>
          );
        })}
      </div>
    );
  };

  const renderFormattedChatText = (text: string) => {
    const parts = text.split(/(```[\s\S]*?```)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        const inner = part.slice(3, -3);
        const nl = inner.indexOf('\n');
        const lang = nl > -1 ? inner.slice(0, nl).trim() : '';
        const code = nl > -1 ? inner.slice(nl + 1) : inner;
        return (
          <div key={idx} className="rounded-xl bg-[#07070b] border border-[#242434] overflow-hidden my-1.5">
            <div className="flex items-center justify-between px-3 py-1.5 bg-[#10101a] border-b border-[#1f1f2e] text-[10px] font-mono text-zinc-400">
              <span>{lang || 'code'}</span>
              <button
                type="button"
                onClick={() => handleCopyText(`code-${idx}`, code)}
                className="inline-flex items-center gap-1 text-zinc-300 hover:text-white cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedSnippet === `code-${idx}` ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-3 text-[11px] font-mono text-zinc-200 overflow-x-auto whitespace-pre">
              {code}
            </pre>
          </div>
        );
      }
      return (
        <div key={idx} className="whitespace-pre-wrap leading-relaxed">
          {part.split(/(\*\*.*?\*\*|`[^`]+`)/g).map((seg, sIdx) => {
            if (seg.startsWith('**') && seg.endsWith('**')) {
              return <strong key={sIdx} className="text-zinc-100 font-semibold">{seg.slice(2, -2)}</strong>;
            }
            if (seg.startsWith('`') && seg.endsWith('`')) {
              return <code key={sIdx} className="px-1 py-0.5 rounded bg-[#1a1a28] text-amber-300 font-mono text-[11px]">{seg.slice(1, -1)}</code>;
            }
            return <React.Fragment key={sIdx}>{seg}</React.Fragment>;
          })}
        </div>
      );
    });
  };

  const filteredFiles = files.filter(f =>
    f.path.toLowerCase().includes(fileFilter.trim().toLowerCase())
  );
  const hasSandboxHtml =
    studioTab === 'sandbox' &&
    files.some(f => f.path.toLowerCase().endsWith('.html'));

  return (
    <div className="max-w-7xl w-full mx-auto px-3 sm:px-4 py-4 space-y-4 overflow-x-hidden min-w-0">
      {/* Header Control Bar */}
      <div className="bg-[#111118] border border-[#232331] rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-md">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-zinc-100 font-solar tracking-wide">
                {isAdmin
                  ? 'Zaric Self-Update Forge, Domains & Clouds'
                  : 'Live Code, Software Forge, Domains & Clouds'}
              </h2>
              <span className="text-[11px] text-emerald-400 font-medium">
                {isAdmin
                  ? 'Admin Active · Chat & Live Code Ready'
                  : 'Sandbox Forge, Hosted Domains & Cloud Workspaces'}
              </span>
              {isAdmin && onOpenPhoneSync && (
                <button
                  type="button"
                  onClick={onOpenPhoneSync}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-[11px] text-amber-300 cursor-pointer"
                >
                  <Smartphone className="w-3 h-3" />
                  <span>
                    {phoneSyncState ? `Phone Sync Rev #${phoneSyncState.revision}` : 'Phone Sync'}
                  </span>
                </button>
              )}
            </div>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              {isAdmin
                ? 'Talk naturally just like Chat, or ask Zaric to rebuild any area, host live domains, provision clouds, and ship multi-file software.'
                : 'Generate multi-file apps in isolated workspaces, host live web domains, and manage cloud stacks & environment variables.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Primary Mode Switch */}
          <div className="inline-flex flex-wrap rounded-xl bg-[#09090e] border border-[#252536] p-1 gap-1">
            {isAdmin && (
              <button
                onClick={() => setStudioTab('app_source')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  effectiveTab === 'app_source'
                    ? 'bg-amber-500 text-black font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Rebuild Zaric Areas
              </button>
            )}
            <button
              onClick={() => setStudioTab('sandbox')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                effectiveTab === 'sandbox'
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Software Forge
            </button>
            <button
              onClick={() => setStudioTab('domains')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                effectiveTab === 'domains'
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Domains ({domains.length})</span>
            </button>
            <button
              onClick={() => setStudioTab('clouds')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                effectiveTab === 'clouds'
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Clouds ({clouds.length})</span>
            </button>
          </div>

          {(effectiveTab === 'app_source' || effectiveTab === 'sandbox') && (
            <>
              <button
                onClick={() => setAutoApply(prev => !prev)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                  autoApply
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-[#181825] border-[#2b2b3f] text-zinc-400 hover:text-zinc-200'
                }`}
                title="When ON, Zaric writes and verifies code updates immediately from your command (with 1-click rollback)"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{autoApply ? 'Direct Apply: ON' : 'Review Diff First'}</span>
              </button>

              <button
                onClick={() => setTestUntilWorking(prev => !prev)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                  testUntilWorking
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#181825] border-[#2b2b3f] text-zinc-400 hover:text-zinc-200'
                }`}
                title="Iteratively tests TypeScript, unit test suite, and Vite production build (repairing up to 3 times) before keeping any update"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>{testUntilWorking ? 'Test Until Working: ON' : 'Test Gate: OFF'}</span>
              </button>

              <button
                onClick={handleRevertToLastStable}
                disabled={revertingStable}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-950/50 hover:bg-amber-900/60 border border-amber-500/45 text-amber-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                title="Restore the previously verified working snapshot if a recent update looks unstable"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${revertingStable ? 'animate-spin' : ''}`} />
                <span>{revertingStable ? 'Reverting...' : 'Revert to Last Stable'}</span>
              </button>
            </>
          )}

          {isAdmin && effectiveTab === 'app_source' && (
            <>
              <button
                onClick={() => setAutoDeploy(prev => !prev)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                  autoDeploy
                    ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
                    : 'bg-[#181825] border-[#2b2b3f] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{autoDeploy ? 'Auto-Deploy: ON' : 'Manual Deploy'}</span>
              </button>

              <button
                onClick={() => handleDeployLive('build_and_restart')}
                disabled={deploying}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs transition cursor-pointer disabled:opacity-50 shadow-sm"
              >
                <Rocket className={`w-3.5 h-3.5 ${deploying ? 'animate-pulse' : ''}`} />
                <span>{deploying ? 'Deploying Live...' : 'Build & Deploy Live'}</span>
              </button>
            </>
          )}

          {studioTab === 'sandbox' && files.length > 0 && (
            <button
              onClick={() => handleDownloadSandboxZip()}
              disabled={isZipping}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-xs transition cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isZipping ? 'Zipping...' : 'Export Project ZIP'}</span>
            </button>
          )}

          {hasSandboxHtml && (
            <button
              onClick={handleOpenMultiFilePreview}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Live Preview</span>
            </button>
          )}

          {(effectiveTab === 'sandbox' || isAdmin) && (
            <button
              onClick={() => setShowSandboxRunner(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-medium transition cursor-pointer"
              title="Write and run JS/HTML in Zaric's isolated V8 sandbox"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Run in Sandbox</span>
            </button>
          )}

          {isAdmin && (
            <>
              <button
                onClick={handleScanAndRepairApp}
                disabled={scanningAndRepairing}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-700/60 text-emerald-300 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                title="Run real-time diagnostic scan & automated repair across endpoints"
              >
                <ScanSearch className={`w-3.5 h-3.5 ${scanningAndRepairing ? 'animate-pulse' : ''}`} />
                <span>{scanningAndRepairing ? 'Scanning...' : 'Scan & Repair App'}</span>
              </button>

              <button
                onClick={handleRunTypeCheck}
                disabled={typeChecking}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2b2b3f] text-zinc-200 text-xs transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${typeChecking ? 'animate-spin' : ''}`} />
                <span>{typeChecking ? 'Checking...' : 'Type Check'}</span>
              </button>
            </>
          )}

          {(studioTab === 'app_source' || studioTab === 'sandbox') && (
            <button
              onClick={handleClearChat}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2b2b3f] text-zinc-400 hover:text-zinc-200 text-xs transition cursor-pointer"
              title="Clear discussion thread (keeps applied update history)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear Thread</span>
            </button>
          )}
        </div>
      </div>

      {/* Sovereign Lock Active Banner */}
      {sovereignStatus?.locked && sovereignStatus?.freezeSourceEdits && studioTab === 'app_source' && (
        <div className="p-3 rounded-xl border bg-amber-950/25 border-amber-500/40 text-amber-200 text-xs flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>Sovereign Lock Active:</strong> Live Ra source edits &amp; external conduits are frozen under your Owner Sovereign Code. Unlock in <strong>Privacy &amp; Security → Sovereign Lock</strong> whenever you want to modify Ra again.
          </span>
        </div>
      )}

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.kind === 'success'
              ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-200'
              : banner.kind === 'error'
              ? 'bg-red-950/30 border-red-700/50 text-red-200'
              : 'bg-amber-950/25 border-amber-600/40 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(banner.kind === 'success' || banner.kind === 'info') &&
              (banner.text.includes('reload') || banner.text.includes('Reload')) && (
                <button
                  onClick={() => window.location.reload()}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black font-semibold text-[11px] cursor-pointer"
                >
                  Reload App
                </button>
              )}
            <button onClick={() => setBanner(null)} className="text-zinc-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Optional TypeScript Output Box */}
      {lastTypeCheck && !lastTypeCheck.passed && (
        <div className="bg-[#140d0f] border border-red-800/50 rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-red-300 font-medium">
            <span>TypeScript Compiler Output ({lastTypeCheck.durationMs}ms)</span>
            <button onClick={() => setLastTypeCheck(null)} className="text-zinc-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <pre className="text-[11px] font-mono text-red-200/90 whitespace-pre-wrap max-h-40 overflow-y-auto bg-black/50 p-2.5 rounded-lg">
            {lastTypeCheck.output}
          </pre>
        </div>
      )}

      {/* Live Build & Re-Deployment Pipeline Status */}
      {(deploying || lastDeployment) && studioTab === 'app_source' && (
        <div className="bg-[#0d0e15] border border-[#242436] rounded-2xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <Rocket
              className={`w-4 h-4 shrink-0 ${
                deploying
                  ? 'text-amber-400 animate-bounce'
                  : lastDeployment?.status === 'failed'
                  ? 'text-red-400'
                  : 'text-emerald-400'
              }`}
            />
            <div className="min-w-0">
              <div className="font-medium text-zinc-200 truncate">
                {deploying ? deployStage || 'Building & re-deploying...' : lastDeployment?.message}
              </div>
              {lastDeployment && !deploying && (
                <div className="text-[11px] font-mono text-zinc-400 flex flex-wrap items-center gap-2.5 mt-0.5">
                  <span>TS Check: {lastDeployment.typeCheck.passed ? 'PASS' : 'FAIL'} ({lastDeployment.typeCheck.durationMs}ms)</span>
                  {lastDeployment.viteBuild && (
                    <span>Vite Build: {lastDeployment.viteBuild.passed ? 'PASS' : 'FAIL'} ({lastDeployment.viteBuild.durationMs}ms)</span>
                  )}
                  <span>Updated {new Date(lastDeployment.completedAt).toLocaleTimeString()}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 1: DOMAINS & HOSTING STUDIO                                   */}
      {/* ================================================================ */}
      {studioTab === 'domains' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-[#111118] border border-[#232331] rounded-2xl p-4 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Create or Host a Live Domain</h3>
              <p className="text-xs text-zinc-400 mt-1">
                Launch a live hosted URL on Ra immediately, attach your own custom domain name, or turn any Ra area into a standalone web domain.
              </p>
            </div>

            <form onSubmit={handleCreateDomain} className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Domain / Brand Name</label>
                <input
                  type="text"
                  value={domTitle}
                  onChange={e => setDomTitle(e.target.value)}
                  placeholder="e.g. Nova Markets Portal"
                  className="w-full bg-[#09090e] border border-[#262638] focus:border-amber-500/50 rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-300 mb-1">Custom Hostname (Optional)</label>
                <input
                  type="text"
                  value={domHostname}
                  onChange={e => setDomHostname(e.target.value)}
                  placeholder="e.g. app.mydomain.com (leave blank for instant /d/slug)"
                  className="w-full bg-[#09090e] border border-[#262638] focus:border-amber-500/50 rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Source Type</label>
                  <select
                    value={domTargetType}
                    onChange={e => setDomTargetType(e.target.value === 'ra_area' ? 'ra_area' : 'project')}
                    className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                  >
                    <option value="project">Software / Site Project</option>
                    {isAdmin && areas.length > 0 && (
                      <option value="ra_area">Recreate Ra Area</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-300 mb-1">TLS / Routing Mode</label>
                  <select
                    value={domSslMode}
                    onChange={e => setDomSslMode(e.target.value as any)}
                    className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                  >
                    <option value="auto_proxy">Auto Proxy (Cloud Run / Edge)</option>
                    <option value="cloudflare">Cloudflare Proxied DNS</option>
                    <option value="caddy">Caddy Auto-HTTPS</option>
                  </select>
                </div>
              </div>

              {domTargetType === 'ra_area' ? (
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Ra Area to Recreate</label>
                  <select
                    value={domAreaId}
                    onChange={e => setDomAreaId(e.target.value)}
                    className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                  >
                    {areas.map(a => (
                      <option key={a.id} value={a.id}>
                        {a.label} ({a.category})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Bind Existing Project (or Auto-Create New)</label>
                  <select
                    value={domProjectId}
                    onChange={e => setDomProjectId(e.target.value)}
                    className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                  >
                    <option value="">Create fresh hosted domain workspace</option>
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.fileCount} files)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={creatingDomain || !domTitle.trim()}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {creatingDomain ? 'Creating Live Domain...' : 'Create & Launch Domain'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {domains.length === 0 ? (
              <div className="bg-[#111118] border border-[#232331] rounded-2xl p-8 text-center text-xs text-zinc-400 space-y-2">
                <Globe className="w-7 h-7 text-amber-400 mx-auto" />
                <p>No domains created yet. Launch one on the left to host live sites at /d/your-domain/ or connect custom DNS.</p>
              </div>
            ) : (
              domains.map(dom => (
                <div key={dom.id} className="bg-[#111118] border border-[#252536] rounded-2xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-zinc-100">{dom.title}</span>
                        <span className={`text-[11px] font-medium ${dom.status === 'live' ? 'text-emerald-400' : 'text-amber-300'}`}>
                          {dom.status === 'live' ? 'Live' : 'DNS Pending'}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-zinc-400 mt-0.5">
                        Route: /d/{dom.slug}/ {dom.hostname ? `· Host: ${dom.hostname}` : ''} · Project: {dom.projectId}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={() => setPreviewFrame({ title: dom.title, url: `/d/${encodeURIComponent(dom.slug)}/` })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Open Live</span>
                      </button>

                      <button
                        onClick={() => {
                          setSelectedProjectId(dom.projectId);
                          setAppTarget('domain_site');
                          setStudioTab('sandbox');
                          setPrompt(`Design and build the complete web experience for hosted domain "${dom.title}" (${dom.hostname || `/d/${dom.slug}/`}): `);
                          composerRef.current?.focus();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#191926] hover:bg-[#232336] border border-[#2d2d42] text-zinc-200 text-xs cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5 text-amber-400" />
                        <span>Build with Ra</span>
                      </button>

                      <button
                        onClick={() => handleVerifyDomainDns(dom.id)}
                        disabled={verifyingDomainId === dom.id}
                        className="px-3 py-1.5 rounded-lg bg-[#191926] hover:bg-[#232336] border border-[#2d2d42] text-zinc-200 text-xs cursor-pointer disabled:opacity-50"
                      >
                        {verifyingDomainId === dom.id ? 'Checking DNS...' : 'Verify DNS'}
                      </button>

                      <button
                        onClick={() => handleDeleteDomain(dom.id)}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-950/30 cursor-pointer"
                        title="Remove domain binding"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {dom.lastDnsCheck && (
                    <div className="text-[11px] bg-[#09090e] border border-[#222232] rounded-xl p-2.5 text-zinc-300">
                      <span className="font-semibold text-amber-300">DNS Status: </span>
                      {dom.lastDnsCheck.message}
                      {dom.lastDnsCheck.records.length > 0 && (
                        <span className="font-mono text-zinc-400"> ({dom.lastDnsCheck.records.join(', ')})</span>
                      )}
                    </div>
                  )}

                  {dom.infra && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                      <div className="bg-[#09090e] border border-[#222232] rounded-xl p-3 space-y-1.5">
                        <div className="font-semibold text-zinc-300">DNS Records for Registrar</div>
                        {dom.infra.dnsRecords.map((rec, idx) => (
                          <div key={idx} className="font-mono text-zinc-400 break-all">
                            {rec.type} · {rec.name} → {rec.value}
                          </div>
                        ))}
                      </div>

                      <div className="bg-[#09090e] border border-[#222232] rounded-xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-zinc-300">
                            {dom.sslMode === 'caddy' ? 'Caddy Auto-TLS Config' : 'Nginx Reverse Proxy'}
                          </span>
                          <button
                            onClick={() =>
                              handleCopyText(
                                dom.id,
                                dom.sslMode === 'caddy' ? dom.infra!.caddyfile : dom.infra!.nginxConfig
                              )
                            }
                            className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 cursor-pointer"
                          >
                            {copiedSnippet === dom.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedSnippet === dom.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <pre className="font-mono text-[10px] text-zinc-400 overflow-x-auto">
                          {dom.sslMode === 'caddy' ? dom.infra.caddyfile : dom.infra.nginxConfig}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: CLOUD INFRASTRUCTURE FORGE                                 */}
      {/* ================================================================ */}
      {studioTab === 'clouds' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-[#111118] border border-[#232331] rounded-2xl p-4 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Create Cloud Infrastructure Stack</h3>
              <p className="text-xs text-zinc-400 mt-1">
                Generate production Terraform, Docker Compose, Kubernetes YAML, and persistent runtime KV configuration for your own private or multi-cloud stack.
              </p>
            </div>

            <form onSubmit={handleCreateCloud} className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Cloud Stack Name</label>
                <input
                  type="text"
                  value={cloudName}
                  onChange={e => setCloudName(e.target.value)}
                  placeholder="e.g. Ra Production Cloud"
                  className="w-full bg-[#09090e] border border-[#262638] focus:border-amber-500/50 rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Cloud Provider</label>
                  <select
                    value={cloudProvider}
                    onChange={e => setCloudProvider(e.target.value as CloudProviderTarget)}
                    className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                  >
                    <option value="gcp_cloud_run">Google Cloud Run + GCS</option>
                    <option value="aws_ecs">AWS ECS + S3 + RDS</option>
                    <option value="cloudflare_edge">Cloudflare Edge + R2 + D1</option>
                    <option value="kubernetes">Kubernetes Cluster</option>
                    <option value="docker_selfhosted">Self-Hosted Docker Cloud</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Region</label>
                  <input
                    type="text"
                    value={cloudRegion}
                    onChange={e => setCloudRegion(e.target.value)}
                    placeholder="us-west1"
                    className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-300 mb-1">Managed Cloud Services (comma-separated)</label>
                <input
                  type="text"
                  value={cloudServices}
                  onChange={e => setCloudServices(e.target.value)}
                  className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={creatingCloud || !cloudName.trim()}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {creatingCloud ? 'Provisioning Cloud Blueprint...' : 'Provision Cloud Stack & Terraform'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {clouds.length === 0 ? (
              <div className="bg-[#111118] border border-[#232331] rounded-2xl p-8 text-center text-xs text-zinc-400 space-y-2">
                <Cloud className="w-7 h-7 text-amber-400 mx-auto" />
                <p>No cloud stacks created yet. Provision one on the left to generate Terraform, Docker, Kubernetes, and runtime KV storage.</p>
              </div>
            ) : (
              clouds.map(cld => {
                const draft = kvDraftByCloud[cld.id] || { key: '', value: '' };
                return (
                  <div key={cld.id} className="bg-[#111118] border border-[#252536] rounded-2xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-zinc-100">{cld.name}</div>
                        <div className="text-xs font-mono text-zinc-400 mt-0.5">
                          {cld.provider} · Region: {cld.region} · Project: {cld.projectId}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          onClick={() => {
                            setSelectedProjectId(cld.projectId);
                            setAppTarget('cloud_infra');
                            setStudioTab('sandbox');
                            setPrompt(`Extend cloud stack "${cld.name}" (${cld.provider}) with: `);
                            composerRef.current?.focus();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#191926] hover:bg-[#232336] border border-[#2d2d42] text-zinc-200 text-xs cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5 text-amber-400" />
                          <span>Customize with Ra</span>
                        </button>

                        <button
                          onClick={() => handleDownloadSandboxZip(cld.projectId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-xs cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export Cloud ZIP</span>
                        </button>

                        <button
                          onClick={() => handleDeleteCloud(cld.id)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-950/30 cursor-pointer"
                          title="Delete cloud stack"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="text-xs text-zinc-400">
                      Services: {cld.services.join(' · ')}
                    </div>

                    {/* Persistent Cloud KV Config Store */}
                    <div className="bg-[#09090e] border border-[#222232] rounded-xl p-3 space-y-2">
                      <div className="text-[11px] font-semibold text-zinc-300">Persistent Cloud Config &amp; KV Store</div>
                      <div className="space-y-1">
                        {Object.entries(cld.kvStore).map(([k, v]) => (
                          <div key={k} className="flex items-center justify-between gap-2 text-[11px] font-mono bg-[#11111a] px-2.5 py-1.5 rounded-lg">
                            <span className="text-amber-300 truncate">{k}</span>
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-zinc-300 truncate">{v}</span>
                              <button
                                onClick={() => handleSaveCloudKv(cld.id, k, null)}
                                className="text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                                title="Remove key"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={draft.key}
                          onChange={e =>
                            setKvDraftByCloud(prev => ({
                              ...prev,
                              [cld.id]: { ...draft, key: e.target.value },
                            }))
                          }
                          placeholder="KEY_NAME"
                          className="flex-1 bg-[#11111a] border border-[#262638] rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-zinc-100 outline-none"
                        />
                        <input
                          type="text"
                          value={draft.value}
                          onChange={e =>
                            setKvDraftByCloud(prev => ({
                              ...prev,
                              [cld.id]: { ...draft, value: e.target.value },
                            }))
                          }
                          placeholder="value"
                          className="flex-1 bg-[#11111a] border border-[#262638] rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-zinc-100 outline-none"
                        />
                        <button
                          onClick={() => handleSaveCloudKv(cld.id, draft.key, draft.value)}
                          disabled={!draft.key.trim()}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-[11px] cursor-pointer disabled:opacity-40"
                        >
                          Save KV
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3 & 4: REBUILD RA AREAS OR UNIVERSAL SOFTWARE FORGE           */}
      {/* ================================================================ */}
      {(effectiveTab === 'app_source' || effectiveTab === 'sandbox') && (
        <>
          {/* Area Rebuilder Selector when in app_source */}
          {isAdmin && effectiveTab === 'app_source' && areas.length > 0 && (
            <div className="bg-[#111118] border border-[#232331] rounded-2xl p-3 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-300">
                  Quick Area Target (Rebuild Any Ra Area or Create New Tab):
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedAreaId}
                    onChange={e => handleSelectAreaForRebuild(e.target.value)}
                    className="bg-[#09090e] border border-[#262638] rounded-xl px-3 py-1.5 text-xs text-zinc-100 outline-none"
                  >
                    <option value="all">Auto-Detect Across All Areas</option>
                    <option value="new_area">+ Create Brand-New Ra Area / Tab</option>
                    {areas.map(area => (
                      <option key={area.id} value={area.id}>
                        {area.label} · {area.category}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Project Switcher & Expanded Target Selector in Software Forge */}
          {studioTab === 'sandbox' && (
            <div className="bg-[#111118] border border-[#232331] rounded-2xl p-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-zinc-300">Active Workspace:</span>
                  <select
                    value={selectedProjectId}
                    onChange={e => setSelectedProjectId(e.target.value)}
                    className="bg-[#09090e] border border-[#262638] rounded-xl px-3 py-1.5 text-xs text-zinc-100 outline-none"
                  >
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.fileCount} files)
                      </option>
                    ))}
                  </select>
                  {selectedProjectId !== 'default' && (
                    <button
                      onClick={() => handleDeleteProject(selectedProjectId)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-950/30 cursor-pointer"
                      title="Delete selected workspace"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  onClick={() => setShowNewProjectModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-medium cursor-pointer self-start"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>New Project / App / Domain</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-zinc-400 pr-1">Software Stack:</span>
                {(
                  [
                    { id: 'auto', label: 'Auto Architect', icon: <Sparkles className="w-3.5 h-3.5" /> },
                    { id: 'fullstack_nextjs', label: 'Full-Stack SaaS', icon: <Boxes className="w-3.5 h-3.5" /> },
                    { id: 'domain_site', label: 'Live Domain Site', icon: <Globe className="w-3.5 h-3.5" /> },
                    { id: 'cloud_infra', label: 'Cloud Infra (TF/K8s)', icon: <Cloud className="w-3.5 h-3.5" /> },
                    { id: 'desktop_electron', label: 'Desktop (Electron)', icon: <Laptop className="w-3.5 h-3.5" /> },
                    { id: 'mobile_expo', label: 'Mobile (Expo)', icon: <Smartphone className="w-3.5 h-3.5" /> },
                    { id: 'mobile_swiftui', label: 'iPhone (SwiftUI)', icon: <Smartphone className="w-3.5 h-3.5" /> },
                    { id: 'backend_node', label: 'Node+TS API', icon: <Server className="w-3.5 h-3.5" /> },
                    { id: 'python_ai', label: 'Python / FastAPI', icon: <Cpu className="w-3.5 h-3.5" /> },
                    { id: 'browser_ext', label: 'Browser Extension', icon: <Puzzle className="w-3.5 h-3.5" /> },
                    { id: 'cli_tool', label: 'CLI / SDK', icon: <Terminal className="w-3.5 h-3.5" /> },
                    { id: 'pwa_web', label: 'Offline PWA', icon: <Globe className="w-3.5 h-3.5" /> },
                  ] as Array<{ id: AppPlatformTarget; label: string; icon: React.ReactNode }>
                ).map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setAppTarget(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                      appTarget === opt.id
                        ? 'bg-amber-500 text-black border-amber-400 font-semibold'
                        : 'bg-[#09090e] border-[#242435] text-zinc-300 hover:border-amber-500/40'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Main Split Studio */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Conversational Prompt & File Pinning (7 cols) */}
            <div className="lg:col-span-7 min-w-0 flex flex-col bg-[#111118] border border-[#232331] rounded-2xl overflow-hidden min-h-[420px] lg:min-h-[540px] lg:max-h-[75vh]">
              {/* Target Files Picker Bar */}
              <div className="border-b border-[#232331] bg-[#0d0d14] px-4 py-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => setShowFilePicker(prev => !prev)}
                    className="flex items-center gap-2 text-xs text-zinc-300 hover:text-amber-300 transition cursor-pointer"
                  >
                    <FolderSearch className="w-4 h-4 text-amber-400" />
                    <span className="font-medium">
                      {pinnedFiles.length > 0
                        ? `${pinnedFiles.length} file(s) pinned for Ra`
                        : `Autonomous inspection (${files.length} files in ${
                            studioTab === 'app_source' ? 'Ra source' : selectedProjectId
                          })`}
                    </span>
                    {showFilePicker ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>

                  {pinnedFiles.length > 0 && (
                    <button
                      onClick={() => setPinnedFiles([])}
                      className="text-[11px] text-zinc-400 hover:text-amber-300 cursor-pointer"
                    >
                      Clear pins
                    </button>
                  )}
                </div>

                {showFilePicker && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={fileFilter}
                      onChange={e => setFileFilter(e.target.value)}
                      placeholder="Filter files by path (e.g. DeckView, terraform, index.html)..."
                      className="w-full bg-[#07070c] border border-[#262638] rounded-lg px-3 py-1.5 text-xs text-zinc-200 outline-none focus:border-amber-500/40"
                    />
                    <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                      {filteredFiles.map(f => {
                        const isPinned = pinnedFiles.includes(f.path);
                        return (
                          <div
                            key={f.path}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-[#161622] text-[11px]"
                          >
                            <button
                              onClick={() => togglePinFile(f.path)}
                              className={`flex items-center gap-2 text-left truncate flex-1 cursor-pointer font-mono ${
                                isPinned ? 'text-amber-300 font-semibold' : 'text-zinc-300'
                              }`}
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded border flex items-center justify-center text-[9px] shrink-0 ${
                                  isPinned
                                    ? 'bg-amber-500 border-amber-400 text-black font-bold'
                                    : 'border-zinc-600'
                                }`}
                              >
                                {isPinned ? '✓' : ''}
                              </span>
                              <span className="truncate">{f.path}</span>
                            </button>
                            <button
                              onClick={() => handleInspectFile(f.path)}
                              className="text-zinc-500 hover:text-zinc-200 p-1 shrink-0 cursor-pointer"
                              title="Read file"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Conversation History */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-8 px-2 space-y-5">
                    <div className="w-11 h-11 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                      <Sparkles className="w-5 h-5 text-amber-400" />
                    </div>
                    <div className="space-y-1 max-w-md">
                      <h3 className="text-sm font-semibold text-zinc-100">
                        {studioTab === 'app_source'
                          ? 'Chat normally or rebuild any part of Zaric'
                          : 'Build any software, full-stack app, domain, or cloud'}
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Ask questions and talk casually just like normal Chat, or command Zaric to edit files, run TypeScript checks, and deploy with 1-click rollback.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg text-left">
                      {studioTab === 'app_source' ? (
                        <>
                          <button
                            onClick={() => handleSelectAreaForRebuild('new_area')}
                            className="p-3 rounded-xl bg-[#161622] hover:bg-[#1d1d2d] border border-[#27273a] text-xs transition cursor-pointer"
                          >
                            <div className="font-semibold text-zinc-200">Create a brand-new Zaric Area</div>
                            <div className="text-[11px] text-zinc-400 mt-0.5">
                              Add a complete new tab, UI screen, and backend engine
                            </div>
                          </button>
                          <button
                            onClick={() => {
                              setPrompt('Upgrade Book One & Bible to add a timeline tracker: ');
                              composerRef.current?.focus();
                            }}
                            className="p-3 rounded-xl bg-[#161622] hover:bg-[#1d1d2d] border border-[#27273a] text-xs transition cursor-pointer"
                          >
                            <div className="font-semibold text-zinc-200">Upgrade an existing area</div>
                            <div className="text-[11px] text-zinc-400 mt-0.5">
                              Redesign Chat, Book One &amp; Bible, Brain Cortex, or Memory Vault
                            </div>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              setAppTarget('fullstack_nextjs');
                              setPrompt('Build a complete Full-Stack SaaS application with authentication, database schema, API routes, and dashboard for: ');
                              composerRef.current?.focus();
                            }}
                            className="p-3 rounded-xl bg-[#161622] hover:bg-[#1d1d2d] border border-[#27273a] text-xs transition cursor-pointer"
                          >
                            <div className="font-semibold text-zinc-200">Build a Full-Stack SaaS / Web App</div>
                            <div className="text-[11px] text-zinc-400 mt-0.5">
                              Complete frontend, API routes, DB schema &amp; ZIP export
                            </div>
                          </button>
                          <button
                            onClick={() => {
                              setAppTarget('cloud_infra');
                              setPrompt('Build a complete production cloud infrastructure with Terraform, Docker Compose, Kubernetes YAML, and CI/CD scripts for: ');
                              composerRef.current?.focus();
                            }}
                            className="p-3 rounded-xl bg-[#161622] hover:bg-[#1d1d2d] border border-[#27273a] text-xs transition cursor-pointer"
                          >
                            <div className="font-semibold text-zinc-200">Create Cloud &amp; Domain Infrastructure</div>
                            <div className="text-[11px] text-zinc-400 mt-0.5">
                              Terraform, Docker, K8s, Nginx/Caddy &amp; live domain bundles
                            </div>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  messages.map(msg => {
                    const isAdminMsg = msg.sender === 'admin';
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isAdminMsg ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[90%] rounded-2xl px-4 py-3 text-xs leading-relaxed space-y-2 ${
                            isAdminMsg
                              ? 'bg-[#252535] border border-[#34344c] text-zinc-100'
                              : 'bg-[#0b0b12] border border-[#232333] text-zinc-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[10px] font-mono text-zinc-400">
                            <span className={isAdminMsg ? 'text-amber-300' : 'text-emerald-400'}>
                              {isAdminMsg ? 'OWNER' : `ZARIC FORGE${msg.modelUsed ? ` · ${msg.modelUsed}` : ''}`}
                            </span>
                            <div className="flex items-center gap-2">
                              <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(msg.id, msg.content)}
                                className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                                title="Copy message"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {renderFormattedChatText(msg.content)}

                          {msg.inspectedFiles && msg.inspectedFiles.length > 0 && (
                            <div className="pt-1.5 border-t border-[#1e1e2b] text-[10px] font-mono text-zinc-500">
                              Inspected: {msg.inspectedFiles.join(', ')}
                            </div>
                          )}

                          {msg.proposalBatchId && (
                            <button
                              onClick={() =>
                                setExpandedBatches(prev => ({
                                  ...prev,
                                  [msg.proposalBatchId!]: true,
                                }))
                              }
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                            >
                              <FileDiff className="w-3.5 h-3.5" />
                              <span>View staged code update →</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {isGenerating && (
                  <div className="flex items-center gap-2 text-xs text-amber-300 bg-[#0d0d16] border border-amber-500/30 rounded-xl px-3.5 py-2.5">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Zaric is thinking and checking context...</span>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Prompt Composer */}
              <div className="border-t border-[#232331] bg-[#0b0b12] p-3">
                <div className="flex items-end gap-2">
                  <textarea
                    ref={composerRef}
                    rows={2}
                    value={prompt}
                    onChange={e => setPrompt(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendPrompt();
                      }
                    }}
                    placeholder={
                      studioTab === 'app_source'
                        ? 'Talk with Zaric naturally, ask questions, or request edits to any area...'
                        : 'Talk through ideas or describe software, domains, or cloud stacks to build...'
                    }
                    className="flex-1 bg-[#12121c] border border-[#28283a] focus:border-amber-500/50 rounded-xl px-3.5 py-2.5 text-[16px] sm:text-xs text-zinc-100 placeholder:text-zinc-500 outline-none resize-none"
                  />
                  <button
                    onClick={() => handleSendPrompt()}
                    disabled={isGenerating || !prompt.trim()}
                    className="p-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold transition cursor-pointer disabled:opacity-40 shrink-0"
                    title="Send to Zaric Forge"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Staged Code Batches, Diffs, Verification & Rollback (5 cols) */}
            <div className="lg:col-span-5 min-w-0 space-y-3">
              <div className="bg-[#111118] border border-[#232331] rounded-2xl p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-semibold text-zinc-100">
                    Staged Code Updates &amp; Snapshots
                  </span>
                </div>
                <span className="text-[11px] font-mono text-zinc-400">{batches.length} total</span>
              </div>

              <div className="space-y-3 lg:max-h-[68vh] lg:overflow-y-auto overscroll-contain pr-0.5">
                {batches.length === 0 ? (
                  <div className="bg-[#111118] border border-[#232331] rounded-2xl p-8 text-center text-xs text-zinc-500 space-y-2">
                    <FileCode2 className="w-6 h-6 text-zinc-600 mx-auto" />
                    <p>
                      No code patches staged yet. Chat normally on the left or ask Zaric to edit files, domains, or clouds.
                    </p>
                  </div>
                ) : (
                  batches.map(batch => {
                    const isExpanded = Boolean(expandedBatches[batch.id]);
                    const isBusy = busyBatchId === batch.id;
                    const statusColor =
                      batch.status === 'applied'
                        ? 'text-emerald-300'
                        : batch.status === 'failed_check'
                        ? 'text-red-300'
                        : batch.status === 'rolled_back'
                        ? 'text-zinc-300'
                        : batch.status === 'rejected'
                        ? 'text-zinc-500'
                        : 'text-amber-300';

                    const statusText =
                      batch.status === 'applied'
                        ? 'Applied & Verified'
                        : batch.status === 'failed_check'
                        ? 'Auto-Reverted (TS Error)'
                        : batch.status === 'rolled_back'
                        ? 'Rolled Back'
                        : batch.status === 'rejected'
                        ? 'Rejected'
                        : 'Pending Review';

                    return (
                      <div
                        key={batch.id}
                        className="bg-[#111118] border border-[#252536] rounded-2xl p-3.5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            onClick={() =>
                              setExpandedBatches(prev => ({ ...prev, [batch.id]: !isExpanded }))
                            }
                            className="text-left flex-1 min-w-0 cursor-pointer space-y-1"
                          >
                            <div className="flex items-center gap-2 text-[11px] font-mono flex-wrap">
                              <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                              <span className="text-zinc-600">·</span>
                              <span className="text-zinc-400">
                                {batch.scope === 'app_source'
                                  ? 'Ra Source'
                                  : batch.projectId || 'sandbox'}
                              </span>
                              <span className="text-zinc-600">·</span>
                              <span className="text-zinc-400">
                                {batch.edits.length} file{batch.edits.length === 1 ? '' : 's'}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-zinc-100 leading-snug">
                              {batch.planSummary}
                            </div>
                          </button>

                          <button
                            onClick={() =>
                              setExpandedBatches(prev => ({ ...prev, [batch.id]: !isExpanded }))
                            }
                            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </div>

                        {batch.diagnosedIssue && (
                          <div className="text-[11px] bg-[#0b0b12] border border-[#202030] rounded-lg px-2.5 py-2 text-zinc-300">
                            <span className="text-amber-400 font-semibold">Diagnosis: </span>
                            {batch.diagnosedIssue}
                          </div>
                        )}

                        {isExpanded && (
                          <div className="space-y-3 pt-1">
                            {batch.edits.map(edit => {
                              const editKey = `${batch.id}:${edit.filePath}`;
                              const mode = viewModeByEditKey[editKey] || 'diff';
                              return (
                                <div
                                  key={editKey}
                                  className="bg-[#0a0a10] border border-[#222232] rounded-xl p-2.5 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="font-mono text-[11px] font-semibold text-zinc-200 truncate">
                                        {edit.filePath}
                                      </div>
                                      <div className="text-[10px] text-zinc-400">{edit.rationale}</div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        onClick={() =>
                                          setViewModeByEditKey(prev => ({ ...prev, [editKey]: 'diff' }))
                                        }
                                        className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                                          mode === 'diff'
                                            ? 'bg-amber-500/20 text-amber-300'
                                            : 'text-zinc-400 hover:text-white'
                                        }`}
                                      >
                                        Diff
                                      </button>
                                      <button
                                        onClick={() =>
                                          setViewModeByEditKey(prev => ({ ...prev, [editKey]: 'full' }))
                                        }
                                        className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                                          mode === 'full'
                                            ? 'bg-amber-500/20 text-amber-300'
                                            : 'text-zinc-400 hover:text-white'
                                        }`}
                                      >
                                        Full
                                      </button>
                                    </div>
                                  </div>

                                  {mode === 'diff' ? (
                                    renderDiffLines(edit.diffSummary)
                                  ) : (
                                    <pre className="font-mono text-[11px] leading-relaxed overflow-x-auto bg-[#06060a] rounded-lg border border-[#222232] p-2.5 max-h-72 overflow-y-auto text-zinc-200 whitespace-pre-wrap">
                                      {edit.proposedContent}
                                    </pre>
                                  )}
                                </div>
                              );
                            })}

                            {batch.typeCheckResult && !batch.typeCheckResult.passed && (
                              <pre className="font-mono text-[10px] bg-red-950/30 border border-red-800/50 rounded-lg p-2.5 text-red-200 whitespace-pre-wrap max-h-36 overflow-y-auto">
                                {batch.typeCheckResult.output}
                              </pre>
                            )}

                            {batch.testVerification && (
                              <div
                                className={`rounded-lg border p-2.5 text-[11px] space-y-1.5 ${
                                  batch.testVerification.passed
                                    ? 'bg-emerald-950/25 border-emerald-700/45 text-emerald-200'
                                    : 'bg-red-950/25 border-red-700/45 text-red-200'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 font-semibold">
                                  <span>
                                    Test-Until-Working Verification ({batch.testVerification.attempts}/
                                    {batch.testVerification.maxAttempts} attempts)
                                  </span>
                                  <span className="font-mono text-[10px]">
                                    {batch.testVerification.durationMs}ms
                                  </span>
                                </div>
                                <div className="opacity-90">{batch.testVerification.message}</div>
                                {batch.testVerification.history?.length > 0 && (
                                  <div className="space-y-0.5 pt-1 border-t border-white/10 font-mono text-[10px]">
                                    {batch.testVerification.history.map((att, idx) => (
                                      <div key={idx} className="flex items-center justify-between gap-2">
                                        <span className="truncate">
                                          #{att.attempt} [{att.stage}] {att.summary}
                                        </span>
                                        <span>{att.passed ? 'PASS' : 'FAIL'}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1e1e2b]">
                          <span className="text-[10px] font-mono text-zinc-500">
                            {new Date(batch.createdAt).toLocaleTimeString()}
                          </span>

                          <div className="flex flex-wrap items-center gap-2">
                            {batch.status === 'pending' && (
                              <>
                                <button
                                  onClick={() => handleRejectBatch(batch.id)}
                                  disabled={isBusy}
                                  className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] cursor-pointer disabled:opacity-50"
                                >
                                  Reject
                                </button>
                                <button
                                  onClick={() => handleTestAndApplyBatch(batch.id)}
                                  disabled={isBusy}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/45 text-emerald-300 font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                                  title="Run TypeScript + full test suite + Vite build loop until passing before applying"
                                >
                                  <FlaskConical className="w-3 h-3" />
                                  <span>{isBusy ? 'Testing...' : 'Test Loop & Update'}</span>
                                </button>
                                <button
                                  onClick={() => handleApplyBatch(batch.id)}
                                  disabled={isBusy}
                                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                                >
                                  {isBusy ? 'Applying & Checking...' : 'Apply & Verify Code'}
                                </button>
                              </>
                            )}

                            {batch.status === 'failed_check' && (
                              <>
                                <button
                                  onClick={() => handleTestAndApplyBatch(batch.id)}
                                  disabled={isBusy}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/45 text-emerald-300 font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                                >
                                  <FlaskConical className="w-3 h-3" />
                                  <span>{isBusy ? 'Testing...' : 'Test Loop & Update'}</span>
                                </button>
                                <button
                                  onClick={() => handleAutoFixBatch(batch.id)}
                                  disabled={isBusy}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                                >
                                  <Wrench className="w-3 h-3" />
                                  <span>{isBusy ? 'Repairing...' : 'Let Zaric Auto-Fix Errors'}</span>
                                </button>
                              </>
                            )}

                            {batch.status === 'applied' && (
                              <>
                                <button
                                  onClick={() => seedIterationPrompt(batch)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#191926] hover:bg-[#232336] border border-[#2d2d42] text-zinc-200 text-[11px] cursor-pointer"
                                >
                                  Iterate Again
                                </button>
                                <button
                                  onClick={() => handleRollbackBatch(batch.id)}
                                  disabled={isBusy}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] cursor-pointer disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>{isBusy ? 'Reverting...' : 'Rollback'}</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* New Project Modal */}
      {showNewProjectModal && (
        <div className="fixed inset-0 z-50 bg-[#05050a]/90 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateProject}
            className="bg-[#111118] border border-[#2a2a3b] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#232331] pb-2">
              <span className="text-sm font-semibold text-zinc-100">Create Isolated Software Workspace</span>
              <button
                type="button"
                onClick={() => setShowNewProjectModal(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1">Project Name</label>
              <input
                type="text"
                value={newProjectName}
                onChange={e => setNewProjectName(e.target.value)}
                placeholder="e.g. Aura CRM SaaS"
                className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1">Category</label>
              <select
                value={newProjectKind}
                onChange={e => setNewProjectKind(e.target.value as any)}
                className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
              >
                <option value="app">Full-Stack / Desktop / Mobile Software</option>
                <option value="domain">Hosted Website / Domain</option>
                <option value="cloud">Cloud Infrastructure Stack</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1">Description (Optional)</label>
              <input
                type="text"
                value={newProjectDesc}
                onChange={e => setNewProjectDesc(e.target.value)}
                placeholder="Short summary of what Ra is building..."
                className="w-full bg-[#09090e] border border-[#262638] rounded-xl px-3 py-2 text-xs text-zinc-100 outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowNewProjectModal(false)}
                className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs cursor-pointer"
              >
                Create Workspace
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inspect File Modal */}
      {inspectedFile && (
        <div className="fixed inset-0 z-50 bg-[#05050a]/90 flex items-center justify-center p-4">
          <div className="bg-[#111118] border border-[#2a2a3b] rounded-2xl max-w-3xl w-full p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#232331]">
              <span className="font-mono text-xs font-semibold text-amber-300">
                {inspectedFile.path}
              </span>
              <button
                onClick={() => setInspectedFile(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="font-mono text-[11px] text-zinc-200 bg-[#07070c] border border-[#1f1f2d] rounded-xl p-3 max-h-[65vh] overflow-auto whitespace-pre-wrap">
              {inspectedFile.content}
            </pre>
          </div>
        </div>
      )}

      {/* Live Multi-File Preview Modal */}
      {previewFrame && (
        <div className="fixed inset-0 z-50 bg-[#05050a]/92 flex items-center justify-center p-4">
          <div className="bg-[#111118] border border-[#2a2a3b] rounded-2xl max-w-5xl w-full h-[82vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#232331] bg-[#0c0c14]">
              <div className="flex items-center gap-2 text-xs min-w-0">
                <Play className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-semibold text-zinc-100 truncate">
                  Live Preview · {previewFrame.title}
                </span>
                <a
                  href={previewFrame.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:underline shrink-0 ml-2"
                >
                  <span>Open Tab</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <button
                onClick={() => setPreviewFrame(null)}
                className="text-zinc-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <iframe
              title="Ra Live Domain & App Preview"
              sandbox="allow-scripts allow-forms"
              src={previewFrame.url}
              className="flex-1 w-full bg-white border-0"
            />
          </div>
        </div>
      )}

      {/* Isolated Sandbox Writer & V8 Runner Modal */}
      {showSandboxRunner && (
        <div className="fixed inset-0 z-50 bg-[#05050a]/92 flex items-center justify-center p-4">
          <div className="bg-[#111118] border border-[#2a2a3b] rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#232331] bg-[#0c0c14]">
              <div className="flex items-center gap-2 text-xs">
                <Terminal className="w-4 h-4 text-amber-400" />
                <span className="font-semibold text-zinc-100">
                  Zaric Isolated Sandbox Writer &amp; Runner ({selectedProjectId})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSandboxRunner(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5 space-y-1">
                  <label className="block text-[10px] font-mono text-zinc-400 uppercase">
                    Sandbox File Path
                  </label>
                  <input
                    type="text"
                    value={sandboxRunFilePath}
                    onChange={e => setSandboxRunFilePath(e.target.value)}
                    placeholder="sandbox_probe.js"
                    className="w-full bg-[#09090e] border border-[#262638] rounded-lg px-3 py-2 text-xs font-mono text-zinc-100 outline-none focus:border-amber-500/50"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label className="block text-[10px] font-mono text-zinc-400 uppercase">
                    Runtime Mode
                  </label>
                  <select
                    value={sandboxRunLanguage}
                    onChange={e => {
                      const nextLang = e.target.value === 'html' ? 'html' : 'js';
                      setSandboxRunLanguage(nextLang);
                      if (nextLang === 'html' && sandboxRunFilePath.endsWith('.js')) {
                        setSandboxRunFilePath('sandbox_preview.html');
                      } else if (nextLang === 'js' && sandboxRunFilePath.endsWith('.html')) {
                        setSandboxRunFilePath('sandbox_probe.js');
                      }
                    }}
                    className="w-full bg-[#09090e] border border-[#262638] rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none"
                  >
                    <option value="js">JavaScript (V8 VM · 3s limit)</option>
                    <option value="html">HTML Preview (Sandboxed Frame)</option>
                  </select>
                </div>
                <div className="sm:col-span-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveAndRunSandbox(false)}
                    disabled={runningSandboxCode}
                    className="px-3 py-2 rounded-lg bg-[#181825] hover:bg-[#222234] border border-[#2b2b3f] text-xs text-zinc-200 cursor-pointer disabled:opacity-50"
                  >
                    Save Only
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveAndRunSandbox(true)}
                    disabled={runningSandboxCode}
                    className="flex-1 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{runningSandboxCode ? 'Running...' : 'Save & Execute'}</span>
                  </button>
                </div>
              </div>

              <textarea
                rows={10}
                value={sandboxRunCode}
                onChange={e => setSandboxRunCode(e.target.value)}
                spellCheck={false}
                className="w-full bg-[#07070c] border border-[#242436] rounded-xl p-3 font-mono text-xs text-zinc-100 outline-none focus:border-amber-500/50"
              />

              {sandboxRunResult && (
                <div className="rounded-xl bg-[#09090e] border border-[#232331] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <span className={sandboxRunResult.ok ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                      <ShieldCheck className="w-3.5 h-3.5 inline mr-1" />
                      {sandboxRunResult.ok ? 'Sandbox Execution Succeeded' : 'Sandbox Execution Failed'}
                    </span>
                    <span className="text-zinc-400 tabular-nums">
                      {sandboxRunResult.language.toUpperCase()} · {sandboxRunResult.durationMs}ms · {sandboxRunResult.filePath}
                    </span>
                  </div>

                  {sandboxRunResult.stdout && (
                    <div>
                      <div className="text-[10px] font-mono uppercase text-zinc-400 mb-1">Stdout</div>
                      <pre className="text-[11px] font-mono text-emerald-200 bg-black/50 rounded-lg p-2.5 overflow-x-auto whitespace-pre-wrap">
                        {sandboxRunResult.stdout}
                      </pre>
                    </div>
                  )}

                  {sandboxRunResult.returnValuePreview && (
                    <div>
                      <div className="text-[10px] font-mono uppercase text-zinc-400 mb-1">Return Value</div>
                      <pre className="text-[11px] font-mono text-amber-200 bg-black/50 rounded-lg p-2.5 overflow-x-auto whitespace-pre-wrap">
                        {sandboxRunResult.returnValuePreview}
                      </pre>
                    </div>
                  )}

                  {sandboxRunResult.stderr && (
                    <div>
                      <div className="text-[10px] font-mono uppercase text-red-400 mb-1">Stderr</div>
                      <pre className="text-[11px] font-mono text-red-200 bg-red-950/30 rounded-lg p-2.5 overflow-x-auto whitespace-pre-wrap">
                        {sandboxRunResult.stderr}
                      </pre>
                    </div>
                  )}

                  {sandboxRunResult.htmlPreview && (
                    <iframe
                      title="Sandbox HTML Output"
                      sandbox=""
                      srcDoc={sandboxRunResult.htmlPreview}
                      className="w-full h-56 rounded-lg bg-white border border-[#232331]"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
