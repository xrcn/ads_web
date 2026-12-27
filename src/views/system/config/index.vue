<template>
  <div class="system-dic-container" >
    <el-card class="business-sheet" shadow="hover">
      <template #header><BusinessHeading caption="System configuration" :total="tableData.total" /></template>
      <div class="system-user-search mb15"  >
        <el-form :model="tableData.param" ref="queryRef" :inline="true" label-width="68px">
          <el-form-item label="参数名称" prop="configName">
            <el-input
                v-model="tableData.param.configName"
                placeholder="请输入参数名称"
                clearable
                @keyup.enter.native="dataList"
            />
          </el-form-item>
          <el-form-item label="参数键名" prop="configKey">
            <el-input
                v-model="tableData.param.configKey"
                placeholder="请输入参数键名"
                clearable
                @keyup.enter.native="dataList"
            />
          </el-form-item>
          <el-form-item label="系统内置" prop="configType" style="width: 200px;">
            <el-select
                v-model="tableData.param.configType"
                placeholder="系统内置"
                clearable
                style="width: 240px"
            >
              <el-option v-for="dict in sys_yes_no"
                 :key="dict.value"
                 :label="dict.label"
                 :value="dict.value"/>
            </el-select>
          </el-form-item>
          <el-form-item label="创建时间" prop="dateRange">
            <el-date-picker
                v-model="tableData.param.dateRange"
                style="width: 240px"
                value-format="YYYY-MM-DD"
                type="daterange"
                range-separator="-"
                start-placeholder="开始日期"
                end-placeholder="结束日期"
            ></el-date-picker>
          </el-form-item>
          <el-form-item>
            <el-button size="default" type="primary" class="ml10" @click="dataList">
              <el-icon>
                <ele-Search />
              </el-icon>
              查询
            </el-button>
            <el-button size="default" @click="resetQuery(queryRef)">
              <el-icon>
                <ele-Refresh />
              </el-icon>
              重置
            </el-button>
            <el-button size="default" type="success" class="ml10" plain  @click="onOpenAddDic">
              <el-icon>
                <ele-FolderAdd />
              </el-icon>
              新增参数
            </el-button>
            <el-button size="default" type="default" class="ml10"  plain   @click="onRowDel(null)">
              <el-icon>
                <ele-Delete />
              </el-icon>
              删除参数
            </el-button>
          </el-form-item>
        </el-form>
      </div>
      <MobileRecordList :data="tableData.data" row-key="configId" data-mobile-view="system-config"><template #desktop><el-table :data="tableData.data" style="width: 100%" @selection-change="handleSelectionChange">
        <el-table-column type="selection" width="55" align="center" />
        <el-table-column label="参数主键" align="center" prop="configId" />
        <el-table-column label="参数名称" align="center" prop="configName" :show-overflow-tooltip="true" />
        <el-table-column label="参数键名" align="center" prop="configKey" :show-overflow-tooltip="true" />
        <el-table-column label="参数键值" align="center" prop="configValue" />
        <el-table-column label="系统内置" align="center" prop="configType" :formatter="typeFormat" />
        <el-table-column label="备注" align="center" prop="remark" :show-overflow-tooltip="true" />
        <el-table-column label="创建时间" align="center" prop="createdAt" width="180" />
        <el-table-column label="操作" width="200">
          <template #default="scope">
            <el-button size="small" text type="primary" @click="onOpenEditDic(scope.row)">修改</el-button>
            <el-button size="small" text type="primary" @click="onRowDel(scope.row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table></template><template #default="{ row }"><div class="mobile-record-card__header"><h3 class="mobile-record-card__title">{{ row.configName }}</h3><el-tag>{{ typeFormat(row) }}</el-tag></div><dl class="mobile-record-card__fields"><div><dt>参数键名</dt><dd>{{ row.configKey }}</dd></div><div><dt>参数键值</dt><dd>{{ row.configValue }}</dd></div><div><dt>备注</dt><dd>{{ row.remark || '-' }}</dd></div></dl><details class="mobile-record-card__details"><summary>查看完整信息</summary><dl class="mobile-record-card__fields"><div><dt>参数主键</dt><dd>{{ row.configId }}</dd></div><div><dt>创建时间</dt><dd>{{ row.createdAt || '-' }}</dd></div></dl></details><div class="mobile-record-card__actions"><el-button type="primary" @click="onOpenEditDic(row)">修改</el-button><el-button type="danger" @click="onRowDel(row)">删除</el-button></div></template></MobileRecordList>
      <pagination
          v-show="tableData.total>0"
          :total="tableData.total"
          v-model:page="tableData.param.pageNum"
          v-model:limit="tableData.param.pageSize"
          @pagination="dataList"
      />
    </el-card>
    <EditConfig ref="editDicRef" @dataList="dataList" :sysYesNoOptions="sys_yes_no"/>
  </div>
</template>

<script setup lang="ts">
import BusinessHeading from '/@/components/businessHeading/index.vue';
import {toRefs,reactive,onMounted,ref,defineComponent,unref,getCurrentInstance} from 'vue';
import { ElMessageBox, ElMessage,FormInstance} from 'element-plus';
import EditConfig from '/@/views/system/config/component/editConfig.vue';
import {deleteConfig, getConfigList} from "/@/api/system/config";

// 定义接口来定义对象的类型
interface TableDataRow {
  configId: number;
  configName: string;
  configKey: string;
  configValue: string,
  configType: number,
  remark: string,
  createdAt: string,
}
interface TableDataState {
  ids:number[];
  tableData: {
    data: Array<TableDataRow>;
    total: number;
    loading: boolean;
    param: {
      pageNum: number;
      pageSize: number;
      configName:string;
      configKey:string;
      configType:string;
      dateRange:string[];
    };
  };
}
defineOptions({ name: "apiV1SystemConfigList"})
const {proxy} = getCurrentInstance() as any;
const addDicRef = ref();
const editDicRef = ref();
const queryRef = ref();
const {sys_yes_no} = proxy.useDict('sys_yes_no')
const state = reactive<TableDataState>({
  ids:[],
  tableData: {
    data: [],
    total: 0,
    loading: false,
    param: {
      dateRange:[],
      pageNum: 1,
      pageSize: 10,
      configName:'',
      configKey:'',
      configType:''
    },
  },
});
const { tableData } = toRefs(state);
// 初始化表格数据
const initTableData = () => {
  dataList()
};
const dataList=()=>{
  getConfigList(state.tableData.param).then((res:any)=>{
    state.tableData.data = res.data.list;
    state.tableData.total = res.data.total;
  });
};
// 打开新增字典弹窗
const onOpenAddDic = () => {
  editDicRef.value.openDialog();
};
// 打开修改字典弹窗
const onOpenEditDic = (row: TableDataRow) => {
  editDicRef.value.openDialog(row);
};
// 删除字典
const onRowDel = (row: TableDataRow|null) => {
  let msg = '你确定要删除所选数据？';
  let ids:number[] = [] ;
  if(row){
    msg = `此操作将永久删除用户：“${row.configName}”，是否继续?`
    ids = [row.configId]
  }else{
    ids = state.ids
  }
  if(ids.length===0){
    ElMessage.error('请选择要删除的数据。');
    return
  }
  ElMessageBox.confirm(msg, '提示', {
    confirmButtonText: '确认',
    cancelButtonText: '取消',
    type: 'warning',
  })
      .then(() => {
        deleteConfig(ids).then(()=>{
          ElMessage.success('删除成功');
          dataList();
        })
      })
      .catch(() => {});
};
// 页面加载时
onMounted(() => {
  initTableData();
});
/** 重置按钮操作 */
const resetQuery = (formEl: FormInstance | undefined) => {
  if (!formEl) return
  formEl.resetFields()
  dataList()
};
// 多选框选中数据
const handleSelectionChange = (selection:TableDataRow[])=> {
  state.ids = selection.map(item => item.configId)
};
// 参数系统内置字典翻译
const typeFormat=(row:TableDataRow) => {
  return proxy.selectDictLabel(unref(sys_yes_no), row.configType);
};
</script>
