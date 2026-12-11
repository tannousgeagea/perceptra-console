import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/ui/card';
import { Button } from '@/components/ui/ui/button';
import { Input } from '@/components/ui/ui/input';
import { Label } from '@/components/ui/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/ui/select';
import { Slider } from '@/components/ui/ui/slider';
import { Switch } from '@/components/ui/ui/switch';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/ui/tabs';
import { AgentManagement } from '@/components/agents/AgentManagement';
import { testProviderConnection } from '@/hooks/useCompute';
import { ComputeProvider, ComputeStrategy, ComputeCredentials, CredentialField, ComputeProfile, ComputeProfileUpdateRequest, canTrain } from '@/types/compute';
import { Cpu, Cloud, Server, Zap, CheckCircle2, XCircle, Loader2, Eye, EyeOff, Key } from 'lucide-react';
import { ComputeProfileCard } from './ComputeProfileCard';
import { NOT_A_LOGIN, credentialAutoComplete } from '@/lib/formAutofill';
import { 
  useComputeProfiles, 
  useComputeProviders,
  useCreateComputeProfile,
  useUpdateComputeProfile,
  useDeleteComputeProfile
} from '@/hooks/useCompute';


const strategyOptions: { value: ComputeStrategy; label: string; description: string }[] = [
  { value: 'cheapest', label: 'Cheapest Available', description: 'Minimize cost per training run' },
  { value: 'fastest', label: 'Fastest (Best GPU)', description: 'Use the most powerful available instance' },
  { value: 'preferred', label: 'Preferred Provider', description: 'Always use the selected provider' },
  { value: 'queue', label: 'Queue on Platform GPUs', description: 'Wait for platform resources' },
];

/** Settings of the runners the platform starts per inference job (compute/runners.py on the hub) */
type RunnerSetting = { key: string; label: string; placeholder: string; hint?: string; numeric?: boolean };
const RUNNER_SETTINGS: Partial<Record<string, RunnerSetting[]>> = {
  kubernetes: [
    { key: 'namespace', label: 'Namespace', placeholder: 'default', hint: 'Where the Jobs are created' },
    { key: 'gpus', label: 'GPUs per job', placeholder: '0', numeric: true, hint: '0 runs on CPU' },
    { key: 'cpu', label: 'CPU per job', placeholder: '1' },
    { key: 'memory', label: 'Memory per job', placeholder: '2Gi' },
  ],
  runpod: [
    { key: 'cloud', label: 'Cloud', placeholder: 'SECURE', hint: 'SECURE or COMMUNITY' },
    { key: 'gpu_count', label: 'GPUs per pod', placeholder: '1', numeric: true },
  ],
};

/** The settings typed in, without empty ones; numbers as numbers */
function runnerSettingsOf(providerType: string, values: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const s of RUNNER_SETTINGS[providerType] ?? []) {
    const v = (values[s.key] ?? '').trim();
    if (v) out[s.key] = s.numeric ? Number(v) : v;
  }
  return out;
}

export function ComputeSettings() {
  const [selectedProvider, setSelectedProvider] = useState<ComputeProvider | null>(null);
  const [testing, setTesting] = useState(false);  
  const [formData, setFormData] = useState({
    name: '',
    instance_type: '',
    strategy: 'queue' as ComputeStrategy,
    max_concurrent_jobs: 5,
    max_cost_per_hour: 10,
    max_training_hours: 24,
    is_default: false,
  });

  const [credentials, setCredentials] = useState<Partial<ComputeCredentials>>({});
  const [runnerSettings, setRunnerSettings] = useState<Record<string, string>>({});
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
  const { data: providers = [], isLoading: loadingProviders } = useComputeProviders();
  const { data: profiles = [], isLoading: loadingProfiles } = useComputeProfiles();
  const createProfile = useCreateComputeProfile({
    onSuccess: (newProfile) => {
      setFormData({
        name: '',
        instance_type: selectedProvider?.available_instances[0]?.name || '',
        strategy: 'queue',
        max_concurrent_jobs: 5,
        max_cost_per_hour: 10,
        max_training_hours: 24,
        is_default: false,
      });
      setCredentials({});
      setRunnerSettings({});
      setShowSecrets({});
    },
  });

  const updateComputeProfileMutation = useUpdateComputeProfile({
    showToast: true, // optional, defaults to true
  });

  const deleteComputeProfileMutation = useDeleteComputeProfile({
    showToast: true, // optional
  });

  useEffect(() => {
    if (providers.length > 0) {
      setSelectedProvider(providers[0]);
      if (providers[0].available_instances.length > 0) {
        setFormData(prev => ({
          ...prev,
          instance_type: providers[0].available_instances[0].name,
        }));
      }
    }
  }, [providers]);

  const handleProviderChange = (providerId: string) => {
    const provider = providers.find(p => p.id === Number(providerId));
    setSelectedProvider(provider || null);
    setCredentials({});
    setRunnerSettings({});
    setShowSecrets({});
    if (provider?.available_instances.length) {
      setFormData(prev => ({
        ...prev,
        instance_type: provider.available_instances[0].name,
      }));
    }
  };

  const getCredentialFields = (providerType: string): CredentialField[] => {
    if (providerType.includes('aws')) {
      return [
        { key: 'aws_access_key_id', label: 'AWS Access Key ID', secret: false },
        { key: 'aws_secret_access_key', label: 'AWS Secret Access Key', secret: true },
        { key: 'aws_region', label: 'AWS Region', secret: false, placeholder: 'us-east-1' },
      ];
    }
    if (providerType.includes('gcp')) {
      return [
        { key: 'gcp_project_id', label: 'GCP Project ID', secret: false },
        { key: 'gcp_service_account_json', label: 'Service Account JSON', secret: true, multiline: true },
      ];
    }
    if (providerType.includes('azure')) {
      return [
        { key: 'azure_subscription_id', label: 'Subscription ID', secret: false },
        { key: 'azure_tenant_id', label: 'Tenant ID', secret: false },
        { key: 'azure_client_id', label: 'Client ID', secret: false },
        { key: 'azure_client_secret', label: 'Client Secret', secret: true },
      ];
    }
    if (providerType === 'kubernetes') {
      return [
        {
          key: 'kubeconfig', label: 'Kubeconfig', secret: true, multiline: true,
          placeholder: 'apiVersion: v1\nkind: Config\n… (use a service account token: sign-in plugins such as aws or gcloud can\'t run on the platform)',
        },
      ];
    }
    if (providerType.includes('runpod')) {
      return [
        { key: 'runpod_api_key', label: 'RunPod API Key', secret: true },
      ];
    }
    if (providerType.includes('lambda')) {
      return [
        { key: 'lambda_api_key', label: 'Lambda Labs API Key', secret: true },
      ];
    }
    return [];
  };

  const toggleSecretVisibility = (key: string) => {
    setShowSecrets(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleTestConnection = async () => {
    if (!selectedProvider) return;
    setTesting(true);
    try {
      // A real test with the credentials typed above; nothing is saved.
      const result = await testProviderConnection(
        selectedProvider.id,
        credentials as Record<string, string>,
        {
          settings: runnerSettingsOf(selectedProvider.provider_type, runnerSettings),
          instance_type: formData.instance_type,
        },
      );
      if (!result.tested) {
        toast.info(result.message);
      } else if (result.valid) {
        toast.success(result.message, { icon: <CheckCircle2 className="h-4 w-4" /> });
      } else {
        toast.error(result.message, { icon: <XCircle className="h-4 w-4" /> });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Connection test failed');
    } finally {
      setTesting(false);
    }
  };

  const handleSaveProfile = () => {
    if (!selectedProvider || !formData.name) {
      toast.error('Please provide a profile name');
      return;
    }
    
    const credentialFields = getCredentialFields(selectedProvider.provider_type);
    if (selectedProvider.requires_user_credentials && credentialFields.length > 0) {
      const missingFields = credentialFields.filter(f => !credentials[f.key as keyof ComputeCredentials]);
      if (missingFields.length > 0) {
        toast.error(`Please fill in: ${missingFields.map(f => f.label).join(', ')}`);
        return;
      }
    }
    
    createProfile.mutate({
      name: formData.name,
      provider_id: selectedProvider.id,
      default_instance_type: formData.instance_type,
      strategy: formData.strategy,
      max_concurrent_jobs: formData.max_concurrent_jobs,
      max_cost_per_hour: formData.max_cost_per_hour,
      max_training_hours: formData.max_training_hours,
      is_default: formData.is_default,
      user_credentials: selectedProvider.requires_user_credentials ? credentials as ComputeCredentials : undefined,
      settings: runnerSettingsOf(selectedProvider.provider_type, runnerSettings),
    });
  };

  const handleDeleteProfile = async (id: string) => {
    deleteComputeProfileMutation.mutate(id);
  };

  const handleSetDefault = async (id: string) => {
    updateComputeProfileMutation.mutate({
      profileId: id,
      request: { is_default: true },
    });
  };

  const handleCredentialsUpdate = (id: string, hasCredentials: boolean) => {
    // setProfiles(profiles.map(p => 
    //   p.id === id ? { ...p, has_credentials: hasCredentials } : p
    // ));

  };

  const handleProfileUpdate = (
    id: string,
    updates: ComputeProfileUpdateRequest
  ) => {
    updateComputeProfileMutation.mutate({
      profileId: id,
      request: updates,
    });
  };

  if (loadingProfiles || loadingProviders) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const loading = createProfile.isPending
  const selectedInstance = selectedProvider?.available_instances.find(
    i => i.name === formData.instance_type
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Compute Settings</h2>
        <p className="text-muted-foreground mt-2">
          Configure computing platforms for training your ML models
        </p>
      </div>

      <Tabs defaultValue="profiles" className="space-y-6">
        <TabsList>
          <TabsTrigger value="profiles">Cloud Profiles</TabsTrigger>
          <TabsTrigger value="agents">On-Premise Agents</TabsTrigger>
        </TabsList>


        <TabsContent value="profiles" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Add Compute Profile</CardTitle>
              <CardDescription>
                Select a compute provider and configure training resources
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="name">Profile Name *</Label>
                <Input
                  id="name"
                  placeholder="e.g., Production Training"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>Compute Provider *</Label>
                <Select
                  value={selectedProvider?.id.toString() || ''}
                  onValueChange={handleProviderChange}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a provider" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((provider) => (
                      <SelectItem key={provider.id} value={provider.id.toString()}>
                        <div className="flex items-center gap-2">
                          {provider.provider_type.includes('gpu') ? (
                            <Zap className="h-4 w-4 text-amber-500" />
                          ) : provider.provider_type.includes('aws') || provider.provider_type.includes('gcp') || provider.provider_type.includes('azure') ? (
                            <Cloud className="h-4 w-4 text-blue-500" />
                          ) : (
                            <Server className="h-4 w-4 text-muted-foreground" />
                          )}
                          <span>{provider.name}</span>
                          {!canTrain(provider) && (
                            <span className="text-xs text-muted-foreground">(inference only)</span>
                          )}
                          {provider.requires_user_credentials && (
                            <span className="text-xs text-muted-foreground">(credentials required)</span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedProvider && (
                  <p className="text-sm text-muted-foreground">{selectedProvider.description}</p>
                )}
                {selectedProvider && !canTrain(selectedProvider) && (
                  <p className="text-sm text-muted-foreground">
                    Runs inference jobs: model comparisons, auto-annotation and Run model. The platform starts one
                    container per job there and stops it when the job ends. Training uses another profile.
                  </p>
                )}
              </div>

              {selectedProvider && selectedProvider.available_instances.length > 1 && (
                <div className="space-y-2">
                  <Label>Instance Type *</Label>
                  <Select
                    value={formData.instance_type}
                    onValueChange={(v) => setFormData({ ...formData, instance_type: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {selectedProvider.available_instances.map((instance) => (
                        <SelectItem key={instance.name} value={instance.name}>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{instance.name}</span>
                            <span className="text-muted-foreground">
                              {instance.vcpus} vCPUs, {instance.memory_gb}GB
                              {instance.gpu_type && `, ${instance.gpu_count}x ${instance.gpu_type}`}
                            </span>
                            {instance.cost_per_hour && (
                              <span className="text-primary">${instance.cost_per_hour}/hr</span>
                            )}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  
                  {selectedInstance && (
                    <div className="rounded-lg bg-muted p-3 text-sm">
                      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                        <div>
                          <span className="text-muted-foreground">vCPUs:</span> {selectedInstance.vcpus}
                        </div>
                        <div>
                          <span className="text-muted-foreground">Memory:</span> {selectedInstance.memory_gb}GB
                        </div>
                        {selectedInstance.gpu_type && (
                          <div>
                            <span className="text-muted-foreground">GPU:</span> {selectedInstance.gpu_count}x {selectedInstance.gpu_type}
                          </div>
                        )}
                        {selectedInstance.cost_per_hour && (
                          <div>
                            <span className="text-muted-foreground">Cost:</span> ${selectedInstance.cost_per_hour}/hr
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {canTrain(selectedProvider) && <div className="space-y-2">
                <Label>Training Strategy</Label>
                <Select
                  value={formData.strategy}
                  onValueChange={(v) => setFormData({ ...formData, strategy: v as ComputeStrategy })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {strategyOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        <div>
                          <span className="font-medium">{option.label}</span>
                          <span className="ml-2 text-muted-foreground text-xs">{option.description}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>}

              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-4">
                  <Label>Max Concurrent Jobs: {formData.max_concurrent_jobs}</Label>
                  <Slider
                    value={[formData.max_concurrent_jobs]}
                    onValueChange={([v]) => setFormData({ ...formData, max_concurrent_jobs: v })}
                    min={1}
                    max={50}
                    step={1}
                  />
                </div>
                {canTrain(selectedProvider) && <div className="space-y-4">
                  <Label>Max Training Hours: {formData.max_training_hours}h</Label>
                  <Slider
                    value={[formData.max_training_hours]}
                    onValueChange={([v]) => setFormData({ ...formData, max_training_hours: v })}
                    min={1}
                    max={168}
                    step={1}
                  />
                </div>}
              </div>

              <div className="space-y-2">
                <Label>Max Cost Per Hour: ${formData.max_cost_per_hour}</Label>
                <Slider
                  value={[formData.max_cost_per_hour]}
                  onValueChange={([v]) => setFormData({ ...formData, max_cost_per_hour: v })}
                  min={1}
                  max={100}
                  step={1}
                />
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  id="is_default"
                  checked={formData.is_default}
                  onCheckedChange={(v) => setFormData({ ...formData, is_default: v })}
                />
                <Label htmlFor="is_default">Set as default profile</Label>
              </div>


              {selectedProvider && RUNNER_SETTINGS[selectedProvider.provider_type] && (
                <div className="space-y-3">
                  <Label className="text-base font-medium">Each job's container</Label>
                  <div className="grid gap-4 md:grid-cols-2">
                    {RUNNER_SETTINGS[selectedProvider.provider_type]!.map((s) => (
                      <div key={s.key} className="space-y-1">
                        <Label htmlFor={`runner-${s.key}`}>{s.label}</Label>
                        <Input
                          id={`runner-${s.key}`}
                          inputMode={s.numeric ? 'numeric' : undefined}
                          placeholder={s.placeholder}
                          value={runnerSettings[s.key] ?? ''}
                          onChange={(e) => setRunnerSettings({ ...runnerSettings, [s.key]: e.target.value })}
                        />
                        {s.hint && <p className="text-xs text-muted-foreground">{s.hint}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedProvider?.requires_user_credentials && (
                <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
                  <div className="flex items-center gap-2">
                    <Key className="h-4 w-4 text-primary" />
                    <Label className="text-base font-medium">Provider Credentials</Label>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Enter your {selectedProvider.name} credentials. They're stored encrypted and used only to
                    start and stop this organization's jobs.
                  </p>
                  <div className="grid gap-4 md:grid-cols-2">
                    {getCredentialFields(selectedProvider.provider_type).map((field) => (
                      <div key={field.key} className={field.multiline ? 'md:col-span-2' : ''}>
                        <Label htmlFor={field.key}>{field.label} *</Label>
                        <div className="relative mt-1">
                          {field.multiline ? (
                            <textarea
                              id={field.key}
                              className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                              placeholder={field.placeholder || `Enter ${field.label}`}
                              value={(credentials[field.key as keyof ComputeCredentials] as string) || ''}
                              onChange={(e) => setCredentials({ ...credentials, [field.key]: e.target.value })}
                            />
                          ) : (
                            <>
                              <Input
                                id={field.key}
                                type={field.secret && !showSecrets[field.key] ? 'password' : 'text'}
                                autoComplete={credentialAutoComplete(!!field.secret)}
                                {...NOT_A_LOGIN}
                                placeholder={field.placeholder || `Enter ${field.label}`}
                                value={(credentials[field.key as keyof ComputeCredentials] as string) || ''}
                                onChange={(e) => setCredentials({ ...credentials, [field.key]: e.target.value })}
                                className={field.secret ? 'pr-10' : ''}
                              />
                              {field.secret && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                                  onClick={() => toggleSecretVisibility(field.key)}
                                >
                                  {showSecrets[field.key] ? (
                                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                                  ) : (
                                    <Eye className="h-4 w-4 text-muted-foreground" />
                                  )}
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                {(selectedProvider?.requires_user_credentials ||
                  selectedProvider?.provider_type === 'on-premise-agent') && (
                  <Button variant="outline" onClick={handleTestConnection} disabled={testing}>
                    {testing ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Testing...
                      </>
                    ) : (
                      'Test Connection'
                    )}
                  </Button>
                )}
                <Button onClick={handleSaveProfile} disabled={loading || !formData.name}>
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Profile'
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          <div>
            <h3 className="text-lg font-semibold mb-4">Existing Compute Profiles</h3>
            {profiles.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">
                  <Cpu className="mx-auto h-12 w-12 mb-3 opacity-50" />
                  No compute profiles configured yet
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                {profiles.map((profile) => (
                  <ComputeProfileCard
                    key={profile.id}
                    profile={profile}
                    onDelete={handleDeleteProfile}
                    onSetDefault={handleSetDefault}
                    onCredentialsUpdate={handleCredentialsUpdate}
                    onProfileUpdate={handleProfileUpdate}
                  />
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="agents">
          <AgentManagement />
        </TabsContent>
      </Tabs>
    </div>
  );
}
