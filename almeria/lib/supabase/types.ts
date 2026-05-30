export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      access_log: {
        Row: {
          created_at: string
          evento: string
          id: string
          ip: unknown
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          evento: string
          id?: string
          ip?: unknown
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          evento?: string
          id?: string
          ip?: unknown
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          value: Json
        }
        Insert: {
          key: string
          value: Json
        }
        Update: {
          key?: string
          value?: Json
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          acao: string
          antes: Json | null
          autor: string | null
          created_at: string
          depois: Json | null
          entidade: string
          entidade_id: string | null
          id: string
          ip: unknown
          motivo: string | null
        }
        Insert: {
          acao: string
          antes?: Json | null
          autor?: string | null
          created_at?: string
          depois?: Json | null
          entidade: string
          entidade_id?: string | null
          id?: string
          ip?: unknown
          motivo?: string | null
        }
        Update: {
          acao?: string
          antes?: Json | null
          autor?: string | null
          created_at?: string
          depois?: Json | null
          entidade?: string
          entidade_id?: string | null
          id?: string
          ip?: unknown
          motivo?: string | null
        }
        Relationships: []
      }
      cache_empresas: {
        Row: {
          atualizado_em: string
          cnpj: string
          dados: Json
          expira_em: string
          fonte: string
        }
        Insert: {
          atualizado_em?: string
          cnpj: string
          dados: Json
          expira_em?: string
          fonte?: string
        }
        Update: {
          atualizado_em?: string
          cnpj?: string
          dados?: Json
          expira_em?: string
          fonte?: string
        }
        Relationships: []
      }
      candidaturas: {
        Row: {
          cidade: string
          como_conheceu: string | null
          created_at: string
          disponibilidade: string | null
          email: string
          experiencia_descricao: string | null
          experiencia_vendas: string | null
          id: string
          linkedin: string | null
          motivacao: string | null
          nome: string
          status: string
          telefone: string
        }
        Insert: {
          cidade: string
          como_conheceu?: string | null
          created_at?: string
          disponibilidade?: string | null
          email: string
          experiencia_descricao?: string | null
          experiencia_vendas?: string | null
          id?: string
          linkedin?: string | null
          motivacao?: string | null
          nome: string
          status?: string
          telefone: string
        }
        Update: {
          cidade?: string
          como_conheceu?: string | null
          created_at?: string
          disponibilidade?: string | null
          email?: string
          experiencia_descricao?: string | null
          experiencia_vendas?: string | null
          id?: string
          linkedin?: string | null
          motivacao?: string | null
          nome?: string
          status?: string
          telefone?: string
        }
        Relationships: []
      }
      contracts: {
        Row: {
          activated_at: string | null
          aporte: number
          created_at: string
          data_fim: string | null
          data_inicio: string | null
          id: string
          investor_id: string
          status: Database["public"]["Enums"]["contract_status"]
          taxa_conversao: number
          valor_contratado: number | null
        }
        Insert: {
          activated_at?: string | null
          aporte: number
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          id?: string
          investor_id: string
          status?: Database["public"]["Enums"]["contract_status"]
          taxa_conversao: number
          valor_contratado?: number | null
        }
        Update: {
          activated_at?: string | null
          aporte?: number
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          id?: string
          investor_id?: string
          status?: Database["public"]["Enums"]["contract_status"]
          taxa_conversao?: number
          valor_contratado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "contracts_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: false
            referencedRelation: "investors"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_adjustments: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          contract_id: string
          id: string
          motivo: string
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["approval_status"]
          valor_signed: number
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          contract_id: string
          id?: string
          motivo: string
          requested_at?: string
          requested_by: string
          status?: Database["public"]["Enums"]["approval_status"]
          valor_signed: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          contract_id?: string
          id?: string
          motivo?: string
          requested_at?: string
          requested_by?: string
          status?: Database["public"]["Enums"]["approval_status"]
          valor_signed?: number
        }
        Relationships: [
          {
            foreignKeyName: "credit_adjustments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_buscas: {
        Row: {
          cnaes: string[]
          creditos_usados: number | null
          criado_em: string
          id: string
          params: Json
          total_resultados: number | null
          usuario_id: string
        }
        Insert: {
          cnaes: string[]
          creditos_usados?: number | null
          criado_em?: string
          id?: string
          params?: Json
          total_resultados?: number | null
          usuario_id: string
        }
        Update: {
          cnaes?: string[]
          creditos_usados?: number | null
          criado_em?: string
          id?: string
          params?: Json
          total_resultados?: number | null
          usuario_id?: string
        }
        Relationships: []
      }
      historico_inteligencia: {
        Row: {
          autorizado: boolean | null
          cnpj: string
          confianca: number | null
          criado_em: string | null
          custo_creditos: number | null
          dados_brutos: Json | null
          empresa_nome: string
          fonte: string | null
          id: string
          pergunta: string
          resposta: string | null
          tempo_ms: number | null
          tipo: string
          usuario_id: string
        }
        Insert: {
          autorizado?: boolean | null
          cnpj: string
          confianca?: number | null
          criado_em?: string | null
          custo_creditos?: number | null
          dados_brutos?: Json | null
          empresa_nome: string
          fonte?: string | null
          id?: string
          pergunta: string
          resposta?: string | null
          tempo_ms?: number | null
          tipo: string
          usuario_id: string
        }
        Update: {
          autorizado?: boolean | null
          cnpj?: string
          confianca?: number | null
          criado_em?: string | null
          custo_creditos?: number | null
          dados_brutos?: Json | null
          empresa_nome?: string
          fonte?: string | null
          id?: string
          pergunta?: string
          resposta?: string | null
          tempo_ms?: number | null
          tipo?: string
          usuario_id?: string
        }
        Relationships: []
      }
      houses: {
        Row: {
          created_at: string
          id: string
          nome: string
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          nome: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          status?: string
        }
        Relationships: []
      }
      investors: {
        Row: {
          created_at: string
          id: string
          kyc: Json
          profile_id: string
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          kyc?: Json
          profile_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          kyc?: Json
          profile_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "investors_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          contract_id: string
          created_at: string
          created_by: string | null
          entry_type: Database["public"]["Enums"]["ledger_entry_type"]
          id: string
          ref_id: string | null
          ref_table: string | null
          valor_signed: number
        }
        Insert: {
          contract_id: string
          created_at?: string
          created_by?: string | null
          entry_type: Database["public"]["Enums"]["ledger_entry_type"]
          id?: string
          ref_id?: string | null
          ref_table?: string | null
          valor_signed: number
        }
        Update: {
          contract_id?: string
          created_at?: string
          created_by?: string | null
          entry_type?: Database["public"]["Enums"]["ledger_entry_type"]
          id?: string
          ref_id?: string | null
          ref_table?: string | null
          valor_signed?: number
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      listas: {
        Row: {
          atualizado_em: string
          cnpjs: string[]
          criado_em: string
          descricao: string | null
          id: string
          nome: string
          usuario_id: string
        }
        Insert: {
          atualizado_em?: string
          cnpjs?: string[]
          criado_em?: string
          descricao?: string | null
          id?: string
          nome: string
          usuario_id: string
        }
        Update: {
          atualizado_em?: string
          cnpjs?: string[]
          criado_em?: string
          descricao?: string | null
          id?: string
          nome?: string
          usuario_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          lida: boolean
          payload: Json
          tipo: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          lida?: boolean
          payload?: Json
          tipo: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          lida?: boolean
          payload?: Json
          tipo?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_schedule: {
        Row: {
          contract_id: string
          id: string
          n_parcela: number
          status: Database["public"]["Enums"]["schedule_status"]
          valor: number
          vencimento: string
        }
        Insert: {
          contract_id: string
          id?: string
          n_parcela: number
          status?: Database["public"]["Enums"]["schedule_status"]
          valor: number
          vencimento: string
        }
        Update: {
          contract_id?: string
          id?: string
          n_parcela?: number
          status?: Database["public"]["Enums"]["schedule_status"]
          valor?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_schedule_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      perfis: {
        Row: {
          ativo: boolean
          atualizado_em: string
          cpf: string
          criado_em: string
          foto_url: string | null
          genero: string | null
          id: string
          modulos_permitidos: string[]
          nivel: string
          nome: string | null
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          cpf: string
          criado_em?: string
          foto_url?: string | null
          genero?: string | null
          id: string
          modulos_permitidos?: string[]
          nivel?: string
          nome?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          cpf?: string
          criado_em?: string
          foto_url?: string | null
          genero?: string | null
          id?: string
          modulos_permitidos?: string[]
          nivel?: string
          nome?: string | null
        }
        Relationships: []
      }
      permissions: {
        Row: {
          code: string
          descricao: string
          id: string
        }
        Insert: {
          code: string
          descricao: string
          id?: string
        }
        Update: {
          code?: string
          descricao?: string
          id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          cpf: string | null
          created_at: string
          foto_url: string | null
          id: string
          nome: string
          telefone: string | null
        }
        Insert: {
          cpf?: string | null
          created_at?: string
          foto_url?: string | null
          id: string
          nome: string
          telefone?: string | null
        }
        Update: {
          cpf?: string | null
          created_at?: string
          foto_url?: string | null
          id?: string
          nome?: string
          telefone?: string | null
        }
        Relationships: []
      }
      qr_tokens: {
        Row: {
          consumer_id: string
          consumer_type: Database["public"]["Enums"]["consumer_type"]
          expires_at: string
          id: string
          token_hash: string
          used_at: string | null
        }
        Insert: {
          consumer_id: string
          consumer_type: Database["public"]["Enums"]["consumer_type"]
          expires_at: string
          id?: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          consumer_id?: string
          consumer_type?: Database["public"]["Enums"]["consumer_type"]
          expires_at?: string
          id?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: []
      }
      refunds: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          contract_id: string
          id: string
          motivo: string
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["approval_status"]
          transaction_id: string
          valor: number
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          contract_id: string
          id?: string
          motivo: string
          requested_at?: string
          requested_by: string
          status?: Database["public"]["Enums"]["approval_status"]
          transaction_id: string
          valor: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          contract_id?: string
          id?: string
          motivo?: string
          requested_at?: string
          requested_by?: string
          status?: Database["public"]["Enums"]["approval_status"]
          transaction_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "refunds_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      release_schedule: {
        Row: {
          contract_id: string
          data_liberacao: string
          id: string
          ledger_entry_id: string | null
          n_parcela: number
          status: Database["public"]["Enums"]["schedule_status"]
          valor: number
        }
        Insert: {
          contract_id: string
          data_liberacao: string
          id?: string
          ledger_entry_id?: string | null
          n_parcela: number
          status?: Database["public"]["Enums"]["schedule_status"]
          valor: number
        }
        Update: {
          contract_id?: string
          data_liberacao?: string
          id?: string
          ledger_entry_id?: string | null
          n_parcela?: number
          status?: Database["public"]["Enums"]["schedule_status"]
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "release_schedule_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_id: string
          role_id: string
        }
        Insert: {
          permission_id: string
          role_id: string
        }
        Update: {
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          code: Database["public"]["Enums"]["role_code"]
          id: string
        }
        Insert: {
          code: Database["public"]["Enums"]["role_code"]
          id?: string
        }
        Update: {
          code?: Database["public"]["Enums"]["role_code"]
          id?: string
        }
        Relationships: []
      }
      sub_users: {
        Row: {
          created_at: string
          id: string
          investor_id: string
          limite_por_transacao: number
          profile_id: string
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          investor_id: string
          limite_por_transacao: number
          profile_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          investor_id?: string
          limite_por_transacao?: number
          profile_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_users_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: false
            referencedRelation: "investors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sub_users_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          consumer_id: string
          consumer_type: Database["public"]["Enums"]["consumer_type"]
          contract_id: string
          created_at: string
          house_id: string
          id: string
          operator_id: string
          pedido: Json
          qr_token_id: string | null
          status: Database["public"]["Enums"]["transaction_status"]
          valor: number
        }
        Insert: {
          consumer_id: string
          consumer_type: Database["public"]["Enums"]["consumer_type"]
          contract_id: string
          created_at?: string
          house_id: string
          id?: string
          operator_id: string
          pedido?: Json
          qr_token_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          valor: number
        }
        Update: {
          consumer_id?: string
          consumer_type?: Database["public"]["Enums"]["consumer_type"]
          contract_id?: string
          created_at?: string
          house_id?: string
          id?: string
          operator_id?: string
          pedido?: Json
          qr_token_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "transactions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          house_id: string | null
          id: string
          role_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          house_id?: string | null
          id?: string
          role_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          house_id?: string | null
          id?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      fn_activate_contract: {
        Args: { p_contract_id: string }
        Returns: {
          activated_at: string | null
          aporte: number
          created_at: string
          data_fim: string | null
          data_inicio: string | null
          id: string
          investor_id: string
          status: Database["public"]["Enums"]["contract_status"]
          taxa_conversao: number
          valor_contratado: number | null
        }
        SetofOptions: {
          from: "*"
          to: "contracts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_apply_adjustment_ledger: {
        Args: {
          p_adj: Database["public"]["Tables"]["credit_adjustments"]["Row"]
        }
        Returns: undefined
      }
      fn_approve_adjustment: {
        Args: { p_adjustment_id: string }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          contract_id: string
          id: string
          motivo: string
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["approval_status"]
          valor_signed: number
        }
        SetofOptions: {
          from: "*"
          to: "credit_adjustments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_approve_refund: {
        Args: { p_refund_id: string }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          contract_id: string
          id: string
          motivo: string
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["approval_status"]
          transaction_id: string
          valor: number
        }
        SetofOptions: {
          from: "*"
          to: "refunds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_balance_internal: { Args: { p_contract_id: string }; Returns: number }
      fn_generate_qr_token: {
        Args: {
          p_consumer_id: string
          p_consumer_type: Database["public"]["Enums"]["consumer_type"]
        }
        Returns: string
      }
      fn_get_balance: { Args: { p_contract_id: string }; Returns: number }
      fn_has_role: {
        Args: {
          p_house_id?: string
          p_role: Database["public"]["Enums"]["role_code"]
        }
        Returns: boolean
      }
      fn_is_admin: { Args: never; Returns: boolean }
      fn_list_my_sub_users: {
        Args: never
        Returns: {
          cpf_mascarado: string
          id: string
          limite: number
          nome: string
          status: string
          total_consumido: number
        }[]
      }
      fn_lookup_consumer: {
        Args: { p_cpf?: string; p_nome?: string }
        Returns: {
          consumer_id: string
          consumer_type: Database["public"]["Enums"]["consumer_type"]
          cpf_mascarado: string
          foto_url: string
          nome: string
          titular: string
        }[]
      }
      fn_my_investor_id: { Args: never; Returns: string }
      fn_my_statement: {
        Args: { p_from: string; p_to: string }
        Returns: {
          data: string
          descricao: string
          tipo: Database["public"]["Enums"]["ledger_entry_type"]
          valor: number
        }[]
      }
      fn_pdv_create_transaction: {
        Args: {
          p_house_id: string
          p_pedido?: Json
          p_token: string
          p_valor: number
        }
        Returns: {
          consumer_id: string
          consumer_type: Database["public"]["Enums"]["consumer_type"]
          contract_id: string
          created_at: string
          house_id: string
          id: string
          operator_id: string
          pedido: Json
          qr_token_id: string | null
          status: Database["public"]["Enums"]["transaction_status"]
          valor: number
        }
        SetofOptions: {
          from: "*"
          to: "transactions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_provision_sub_user: {
        Args: {
          p_auth_user_id: string
          p_cpf: string
          p_limite: number
          p_nome: string
        }
        Returns: {
          created_at: string
          id: string
          investor_id: string
          limite_por_transacao: number
          profile_id: string
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "sub_users"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_release_credit: {
        Args: { p_release_schedule_id: string }
        Returns: {
          contract_id: string
          created_at: string
          created_by: string | null
          entry_type: Database["public"]["Enums"]["ledger_entry_type"]
          id: string
          ref_id: string | null
          ref_table: string | null
          valor_signed: number
        }
        SetofOptions: {
          from: "*"
          to: "ledger_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_request_adjustment: {
        Args: { p_contract_id: string; p_motivo: string; p_valor: number }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          contract_id: string
          id: string
          motivo: string
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["approval_status"]
          valor_signed: number
        }
        SetofOptions: {
          from: "*"
          to: "credit_adjustments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_request_refund: {
        Args: { p_motivo: string; p_transaction_id: string }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          contract_id: string
          id: string
          motivo: string
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["approval_status"]
          transaction_id: string
          valor: number
        }
        SetofOptions: {
          from: "*"
          to: "refunds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_resolve_qr_token: {
        Args: { p_token: string }
        Returns: {
          consumer_id: string
          consumer_type: Database["public"]["Enums"]["consumer_type"]
        }[]
      }
      fn_set_sub_user_limit: {
        Args: { p_limite: number; p_sub_id: string }
        Returns: {
          created_at: string
          id: string
          investor_id: string
          limite_por_transacao: number
          profile_id: string
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "sub_users"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_set_sub_user_status: {
        Args: { p_status: string; p_sub_id: string }
        Returns: {
          created_at: string
          id: string
          investor_id: string
          limite_por_transacao: number
          profile_id: string
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "sub_users"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      approval_status: "pending_approval" | "approved" | "rejected" | "executed"
      consumer_type: "investor" | "sub_user"
      contract_status:
        | "draft"
        | "pending_signature"
        | "active"
        | "suspended"
        | "settled"
        | "cancelled"
      ledger_entry_type:
        | "RELEASE_INITIAL"
        | "RELEASE"
        | "CONSUMPTION"
        | "ADJUSTMENT"
        | "REFUND"
      role_code:
        | "INVESTOR"
        | "SUB_USER"
        | "PDV_OPERATOR"
        | "MANAGER"
        | "ADMIN"
        | "SUPER_ADMIN"
      schedule_status: "pending" | "paid" | "released" | "overdue" | "cancelled"
      transaction_status:
        | "pending"
        | "approved"
        | "rejected"
        | "refunded"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      approval_status: ["pending_approval", "approved", "rejected", "executed"],
      consumer_type: ["investor", "sub_user"],
      contract_status: [
        "draft",
        "pending_signature",
        "active",
        "suspended",
        "settled",
        "cancelled",
      ],
      ledger_entry_type: [
        "RELEASE_INITIAL",
        "RELEASE",
        "CONSUMPTION",
        "ADJUSTMENT",
        "REFUND",
      ],
      role_code: [
        "INVESTOR",
        "SUB_USER",
        "PDV_OPERATOR",
        "MANAGER",
        "ADMIN",
        "SUPER_ADMIN",
      ],
      schedule_status: ["pending", "paid", "released", "overdue", "cancelled"],
      transaction_status: [
        "pending",
        "approved",
        "rejected",
        "refunded",
        "cancelled",
      ],
    },
  },
} as const
